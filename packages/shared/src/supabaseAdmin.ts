/**
 * Service-role Supabase access for the agent worker: read a user's profile and
 * persist completed sessions. Bypasses RLS, so never expose this to a browser.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { loadServerEnv } from './env';
import type { HypeResult, TranscriptTurn } from './types';

let cached: SupabaseClient | null = null;

function admin(): SupabaseClient {
	if (cached) return cached;
	const env = loadServerEnv();
	cached = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
		auth: { persistSession: false, autoRefreshToken: false }
	});
	return cached;
}

export interface ProfileRow {
	profile_text: string | null;
	index_dirty: boolean;
}

/** Fetch the user's combined profile text + index freshness flag. */
export async function getProfile(userId: string): Promise<ProfileRow | null> {
	const { data } = await admin()
		.from('profiles')
		.select('profile_text, index_dirty')
		.eq('id', userId)
		.single();
	return (data as ProfileRow | null) ?? null;
}

/** Clear the index_dirty flag after (re)building the user's Moss index. */
export async function markIndexClean(userId: string): Promise<void> {
	await admin().from('profiles').update({ index_dirty: false }).eq('id', userId);
}

export interface SessionRecord extends HypeResult {
	userId: string;
	roomName: string;
	startedAt: string;
	endedAt: string;
	transcript: TranscriptTurn[];
	mossSessionIndex: string | null;
}

/** Persist a completed pep-talk session and return its new id. */
export async function insertSession(rec: SessionRecord): Promise<string> {
	const { data, error } = await admin()
		.from('sessions')
		.insert({
			user_id: rec.userId,
			room_name: rec.roomName,
			started_at: rec.startedAt,
			ended_at: rec.endedAt,
			hype_start: rec.hypeStart,
			hype_end: rec.hypeEnd,
			summary: rec.summary,
			highlights: rec.highlights,
			transcript: rec.transcript,
			moss_session_index: rec.mossSessionIndex
		})
		.select('id')
		.single();
	if (error) throw new Error(`insertSession failed: ${error.message}`);
	return (data as { id: string }).id;
}
