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

/** A finished call's transcript + metadata, written before scoring runs. */
export interface PendingSessionRecord {
	userId: string;
	roomName: string;
	startedAt: string;
	endedAt: string;
	transcript: TranscriptTurn[];
	mossSessionIndex: string | null;
}

/**
 * Persist a session the moment its call ends, before scoring runs, with
 * `status = 'scoring'`. Returning the id lets the caller fill in the score via
 * {@link finalizeSession}. Writing the row up front means an in-progress session
 * shows up in History immediately instead of only once scoring finishes.
 */
export async function insertPendingSession(rec: PendingSessionRecord): Promise<string> {
	const { data, error } = await admin()
		.from('sessions')
		.insert({
			user_id: rec.userId,
			room_name: rec.roomName,
			started_at: rec.startedAt,
			ended_at: rec.endedAt,
			transcript: rec.transcript,
			moss_session_index: rec.mossSessionIndex,
			status: 'scoring'
		})
		.select('id')
		.single();
	if (error) throw new Error(`insertPendingSession failed: ${error.message}`);
	return (data as { id: string }).id;
}

/** Fill in a pending session's scored boost and mark it complete. */
export async function finalizeSession(id: string, result: HypeResult): Promise<void> {
	const { error } = await admin()
		.from('sessions')
		.update({
			hype_start: result.hypeStart,
			hype_end: result.hypeEnd,
			summary: result.summary,
			highlights: result.highlights,
			status: 'complete'
		})
		.eq('id', id);
	if (error) throw new Error(`finalizeSession failed: ${error.message}`);
}

/** Mark a pending session as failed when scoring couldn't complete. */
export async function failSession(id: string): Promise<void> {
	const { error } = await admin().from('sessions').update({ status: 'failed' }).eq('id', id);
	if (error) throw new Error(`failSession failed: ${error.message}`);
}
