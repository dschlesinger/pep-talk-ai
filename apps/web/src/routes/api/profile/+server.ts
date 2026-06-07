/**
 * Save the signed-in user's profile: upload the résumé and/or LinkedIn PDF to
 * storage, parse them (Unsiloed), fetch their GitHub summary, combine everything
 * into profile text, and persist it — marking the Moss index dirty so the agent
 * rebuilds it.
 */
import { json, error, type RequestHandler } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { fetchGithubSummary } from '$lib/server/github';
import { parseResume } from '$lib/server/unsiloed';
import { buildProfileText } from '$lib/server/profile';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '$lib/database.types';

type ProfileInsert = Database['public']['Tables']['profiles']['Insert'];
type DbClient = SupabaseClient<Database>;

const RESUME_BUCKET = 'resumes';

/** Upload a document to the résumé bucket; returns its storage path. */
async function uploadDoc(supabase: DbClient, userId: string, file: File): Promise<string> {
	const path = `${userId}/${Date.now()}-${file.name}`;
	const { error: upErr } = await supabase.storage
		.from(RESUME_BUCKET)
		.upload(path, file, { upsert: true, contentType: file.type || undefined });
	if (upErr) error(500, `Upload failed: ${upErr.message}`);
	return path;
}

/**
 * Parse an uploaded document with Unsiloed; returns the extracted text, or null
 * (pushing a warning) when Unsiloed is unconfigured or the parse fails. `label`
 * names the document in any warning shown to the user.
 */
async function parseDoc(file: File, label: string, warnings: string[]): Promise<string | null> {
	if (!env.UNSILOED_API_KEY) {
		warnings.push(`Unsiloed not configured; ${label} stored but not parsed.`);
		return null;
	}
	try {
		const parsed = await parseResume(file, file.name, env.UNSILOED_API_KEY);
		return parsed.text;
	} catch (e) {
		warnings.push(`${label} parsing failed: ${e instanceof Error ? e.message : String(e)}`);
		return null;
	}
}

export const POST: RequestHandler = async ({ request, locals }) => {
	const { user } = await locals.safeGetSession();
	if (!user) error(401, 'Not authenticated');

	const form = await request.formData();
	const githubUrl = (form.get('github_url') as string | null)?.trim() || null;
	const resume = form.get('resume');
	const linkedinPdf = form.get('linkedin_pdf');

	const warnings: string[] = [];
	const hasNewResume = resume instanceof File && resume.size > 0;
	const hasNewLinkedinPdf = linkedinPdf instanceof File && linkedinPdf.size > 0;
	let resumePath: string | null = null;
	let linkedinPdfPath: string | null = null;
	let resumeText: string | null = null;
	let linkedinText: string | null = null;

	// 1. Uploads (fast). Done before the slow parse so we have the paths to
	// persist immediately in step 2.
	if (hasNewResume) resumePath = await uploadDoc(locals.supabase, user.id, resume);
	if (hasNewLinkedinPdf) linkedinPdfPath = await uploadDoc(locals.supabase, user.id, linkedinPdf);

	// 2. Persist the form-visible fields immediately, before the slow parses and
	// GitHub fetch below. Otherwise a user who navigates back to the profile page
	// mid-parse loads the not-yet-updated row and sees an empty form.
	//
	// Use upsert, not update: the signup trigger normally creates the profile
	// row, but if it's ever missing (e.g. an account that predates the trigger,
	// or an OAuth edge case) an UPDATE silently matches zero rows and PostgREST
	// still returns success — so the save looks fine but nothing persists. Keying
	// on the user id, upsert creates the row when absent and updates it otherwise.
	const earlyUpsert: ProfileInsert = {
		id: user.id,
		github_url: githubUrl
	};
	if (resumePath) earlyUpsert.resume_path = resumePath;
	if (linkedinPdfPath) earlyUpsert.linkedin_pdf_path = linkedinPdfPath;
	const { error: earlyErr } = await locals.supabase
		.from('profiles')
		.upsert(earlyUpsert, { onConflict: 'id' });
	if (earlyErr) error(500, `Saving profile failed: ${earlyErr.message}`);

	// 3. Parse the uploaded documents (slow). When no new file was uploaded, keep
	// the previously parsed text so saving (e.g. to update links) never drops
	// existing context. One read covers both fields.
	if (!hasNewResume || !hasNewLinkedinPdf) {
		const { data: existing } = await locals.supabase
			.from('profiles')
			.select('profile_json')
			.eq('id', user.id)
			.maybeSingle();
		const prior = existing?.profile_json as {
			resumeText?: string | null;
			linkedinText?: string | null;
		} | null;
		resumeText = prior?.resumeText ?? null;
		linkedinText = prior?.linkedinText ?? null;
	}
	if (hasNewResume) resumeText = await parseDoc(resume, 'Résumé', warnings);
	if (hasNewLinkedinPdf) linkedinText = await parseDoc(linkedinPdf, 'LinkedIn PDF', warnings);

	// 4. GitHub summary (optional, best-effort).
	let githubText: string | null = null;
	if (githubUrl) {
		const gh = await fetchGithubSummary(githubUrl, env.GITHUB_TOKEN);
		if (gh) githubText = gh.text;
		else warnings.push('Could not fetch that GitHub profile.');
	}

	// 5. Combine the parsed context + persist. The link/file columns were already
	// written in step 2; this fills in the derived agent context.
	const profileText = buildProfileText({ resumeText, githubText, linkedinText });
	const profileJson: Json = {
		githubUrl,
		hasResume: Boolean(resumePath ?? resumeText),
		hasLinkedinPdf: Boolean(linkedinPdfPath ?? linkedinText),
		githubText,
		resumeText,
		linkedinText
	};

	// Ask for the affected row back so a zero-row update (RLS mismatch / missing
	// row) surfaces as an error instead of a misleading "Saved" with 204.
	const { data: saved, error: dbErr } = await locals.supabase
		.from('profiles')
		.update({ profile_text: profileText, profile_json: profileJson, index_dirty: true })
		.eq('id', user.id)
		.select('id');
	if (dbErr) error(500, `Saving profile failed: ${dbErr.message}`);
	if (!saved?.length) error(500, 'Saving profile failed: no profile row was updated.');

	return json({
		ok: true,
		hasResumeText: Boolean(resumeText),
		hasLinkedinText: Boolean(linkedinText),
		warnings
	});
};
