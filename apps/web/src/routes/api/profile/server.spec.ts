import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mocked collaborators of the profile POST handler.
vi.mock('$env/dynamic/private', () => ({
	env: { UNSILOED_API_KEY: 'test-key', GITHUB_TOKEN: undefined }
}));
vi.mock('$lib/server/unsiloed', () => ({ parseResume: vi.fn() }));
vi.mock('$lib/server/github', () => ({ fetchGithubSummary: vi.fn() }));

import { POST } from './+server';
import { parseResume } from '$lib/server/unsiloed';
import { fetchGithubSummary } from '$lib/server/github';

// Shared call timeline so the Supabase mock and the parseResume mock record a
// single ordered sequence — letting tests assert the early write precedes parse.
let timeline: string[] = [];

/**
 * Build a fake `locals` whose Supabase calls record their order so tests can
 * assert what is persisted, and when, relative to the slow résumé parse.
 */
function makeLocals(priorProfileJson: unknown = null) {
	const updates: Record<string, unknown>[] = [];
	const locals = {
		safeGetSession: async () => ({ user: { id: 'user-1' } }),
		supabase: {
			storage: {
				from: () => ({
					upload: async () => {
						timeline.push('upload');
						return { error: null };
					}
				})
			},
			from: () => ({
				// Early write: upsert so a missing profile row is created, not no-op'd.
				upsert: async (obj: Record<string, unknown>) => {
					timeline.push('upsert');
					updates.push(obj);
					return { error: null };
				},
				// Final write: update(...).eq(...).select('id') — returns the affected
				// row so the handler can detect a zero-row no-op.
				update: (obj: Record<string, unknown>) => {
					timeline.push('update');
					updates.push(obj);
					return {
						eq: () => ({ select: async () => ({ data: [{ id: 'user-1' }], error: null }) })
					};
				},
				select: () => ({
					eq: () => ({ maybeSingle: async () => ({ data: { profile_json: priorProfileJson } }) })
				})
			})
		}
	};
	return { locals, updates };
}

/** A request whose form data carries links and, optionally, uploaded files. */
function makeRequest(
	fields: Record<string, string>,
	files: { resume?: File; linkedinPdf?: File } = {}
): Request {
	const fd = new FormData();
	for (const [k, v] of Object.entries(fields)) fd.set(k, v);
	if (files.resume) fd.set('resume', files.resume);
	if (files.linkedinPdf) fd.set('linkedin_pdf', files.linkedinPdf);
	return new Request('http://localhost/api/profile', { method: 'POST', body: fd });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (locals: any, request: Request) => POST({ request, locals } as any);

beforeEach(() => {
	timeline = [];
	vi.mocked(parseResume)
		.mockReset()
		.mockImplementation(async () => {
			timeline.push('parseResume');
			return { text: 'PARSED RESUME', json: {} };
		});
	vi.mocked(fetchGithubSummary).mockReset().mockResolvedValue({ text: 'GH SUMMARY', json: {} });
});

describe('POST /api/profile', () => {
	it('upserts the link + résumé columns BEFORE the slow résumé parse', async () => {
		const { locals, updates } = makeLocals();
		const resume = new File(['pdf-bytes'], 'cv.pdf', { type: 'application/pdf' });
		const res = await call(locals, makeRequest({ github_url: 'octocat' }, { resume }));

		expect(res.status).toBe(200);
		// Regression: the early write must land before parseResume is invoked,
		// so a mid-parse page revisit never sees an empty form.
		expect(timeline.indexOf('upsert')).toBeLessThan(timeline.indexOf('parseResume'));
		// First write is an upsert keyed on the user id (creates the row if the
		// signup trigger ever missed it) and carries the form-visible fields.
		expect(updates[0]).toMatchObject({
			id: 'user-1',
			github_url: 'octocat',
			resume_path: expect.stringContaining('user-1/')
		});
		expect(updates[0]).not.toHaveProperty('profile_text');
		// Final write carries the derived agent context.
		expect(updates[1]).toHaveProperty('profile_text');
		expect(updates[1]).toHaveProperty('index_dirty', true);
	});

	it('uploads + parses a LinkedIn PDF into the LinkedIn section of profile text', async () => {
		const { locals, updates } = makeLocals();
		const linkedinPdf = new File(['pdf-bytes'], 'Profile.pdf', { type: 'application/pdf' });
		const res = await call(locals, makeRequest({}, { linkedinPdf }));

		expect(res.status).toBe(200);
		// The LinkedIn PDF is uploaded + path persisted in the early upsert.
		expect(updates[0]).toMatchObject({
			id: 'user-1',
			linkedin_pdf_path: expect.stringContaining('user-1/')
		});
		// Parsed text (not the bare URL) lands under the LinkedIn heading.
		expect(updates[1].profile_text).toContain('# LinkedIn');
		expect(updates[1].profile_text).toContain('PARSED RESUME');
		expect((updates[1].profile_json as { linkedinText?: string }).linkedinText).toBe(
			'PARSED RESUME'
		);
	});

	it('keeps the previously parsed résumé text when no new file is uploaded', async () => {
		const { locals, updates } = makeLocals({ resumeText: 'OLD RESUME' });
		const res = await call(locals, makeRequest({ github_url: 'octocat' }));

		expect(res.status).toBe(200);
		expect(parseResume).not.toHaveBeenCalled();
		expect(timeline).not.toContain('upload');
		// Final profile text reuses the prior résumé rather than dropping it.
		expect(updates[1].profile_text).toContain('OLD RESUME');
	});

	it('fails loudly when the final write affects zero rows', async () => {
		// Regression for the silent-no-op bug: an RLS mismatch / missing row makes
		// PostgREST return success with no rows, which used to read as "Saved".
		const { locals } = makeLocals();
		locals.supabase.from = () =>
			({
				upsert: async () => ({ error: null }),
				update: () => ({ eq: () => ({ select: async () => ({ data: [], error: null }) }) }),
				select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) })
			}) as never;
		await expect(call(locals, makeRequest({ github_url: 'octocat' }))).rejects.toMatchObject({
			status: 500
		});
	});

	it('rejects an unauthenticated request', async () => {
		const { locals } = makeLocals();
		locals.safeGetSession = async () => ({ user: null }) as never;
		await expect(call(locals, makeRequest({ github_url: 'octocat' }))).rejects.toMatchObject({
			status: 401
		});
	});
});
