/**
 * Save the signed-in user's profile: upload the résumé to storage, parse it
 * (Unsiloed), fetch their GitHub summary, combine everything into profile text,
 * and persist it — marking the Moss index dirty so the agent rebuilds it.
 */
import { json, error, type RequestHandler } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { fetchGithubSummary } from '$lib/server/github';
import { parseResume } from '$lib/server/unsiloed';
import { buildProfileText } from '$lib/server/profile';
import type { Database, Json } from '$lib/database.types';

type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];

const RESUME_BUCKET = 'resumes';

export const POST: RequestHandler = async ({ request, locals }) => {
	const { user } = await locals.safeGetSession();
	if (!user) error(401, 'Not authenticated');

	const form = await request.formData();
	const linkedinUrl = (form.get('linkedin_url') as string | null)?.trim() || null;
	const githubUrl = (form.get('github_url') as string | null)?.trim() || null;
	const resume = form.get('resume');

	const warnings: string[] = [];
	let resumePath: string | null = null;
	let resumeText: string | null = null;

	// 1. Résumé upload + parse (optional).
	if (resume instanceof File && resume.size > 0) {
		resumePath = `${user.id}/${Date.now()}-${resume.name}`;
		const { error: upErr } = await locals.supabase.storage
			.from(RESUME_BUCKET)
			.upload(resumePath, resume, { upsert: true, contentType: resume.type || undefined });
		if (upErr) error(500, `Résumé upload failed: ${upErr.message}`);

		if (env.UNSILOED_API_KEY) {
			try {
				const parsed = await parseResume(resume, resume.name, env.UNSILOED_API_KEY);
				resumeText = parsed.text;
			} catch (e) {
				warnings.push(`Résumé parsing failed: ${e instanceof Error ? e.message : String(e)}`);
			}
		} else {
			warnings.push('Unsiloed not configured; résumé stored but not parsed.');
		}
	} else {
		// No new résumé uploaded: keep the previously parsed text so saving the
		// profile (e.g. to update links) doesn't drop the résumé from context.
		const { data: existing } = await locals.supabase
			.from('profiles')
			.select('profile_json')
			.eq('id', user.id)
			.single();
		const prior = existing?.profile_json as { resumeText?: string | null } | null;
		resumeText = prior?.resumeText ?? null;
	}

	// 2. GitHub summary (optional, best-effort).
	let githubText: string | null = null;
	if (githubUrl) {
		const gh = await fetchGithubSummary(githubUrl, env.GITHUB_TOKEN);
		if (gh) githubText = gh.text;
		else warnings.push('Could not fetch that GitHub profile.');
	}

	// 3. Combine + persist.
	const profileText = buildProfileText({ resumeText, githubText, linkedinUrl });
	const profileJson: Json = {
		linkedinUrl,
		githubUrl,
		hasResume: Boolean(resumePath),
		githubText,
		resumeText
	};

	const update: ProfileUpdate = {
		linkedin_url: linkedinUrl,
		github_url: githubUrl,
		profile_text: profileText,
		profile_json: profileJson,
		index_dirty: true
	};
	if (resumePath) update.resume_path = resumePath;

	const { error: dbErr } = await locals.supabase.from('profiles').update(update).eq('id', user.id);
	if (dbErr) error(500, `Saving profile failed: ${dbErr.message}`);

	return json({ ok: true, hasResumeText: Boolean(resumeText), warnings });
};
