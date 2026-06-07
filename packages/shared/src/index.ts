/**
 * Public entry point for @pep/shared. Re-exports server-side utilities used by
 * the agent worker and SvelteKit server endpoints. Pure types live in
 * `@pep/shared/types`; env loading in `@pep/shared/env`.
 */
export * from './types';
export { loadServerEnv, type ServerEnv } from './env';
export {
	getMossClient,
	userIndexName,
	chunkProfile,
	ensureUserIndex,
	queryIndexText
} from './moss';
export { scoreSession } from './scoring';
export {
	getProfile,
	markIndexClean,
	insertPendingSession,
	finalizeSession,
	failSession,
	type ProfileRow,
	type PendingSessionRecord
} from './supabaseAdmin';
