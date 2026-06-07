/**
 * Server/worker environment loading + validation.
 *
 * Only import this from the LiveKit agent worker or SvelteKit server code —
 * never from browser-bound modules, since it reads secrets from `process.env`.
 */
import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

const EnvSchema = z.object({
	// LiveKit Cloud
	LIVEKIT_URL: z.string().url(),
	LIVEKIT_API_KEY: z.string().min(1),
	LIVEKIT_API_SECRET: z.string().min(1),

	// minimax (OpenAI-compatible) — drives the live conversation
	MINIMAX_API_KEY: z.string().min(1),
	MINIMAX_MODEL: z.string().default('MiniMax-M2.7'),
	MINIMAX_BASE_URL: z.string().url().default('https://api.minimax.io/v1'),

	// OpenAI — end-of-session structured scoring/summary
	OPENAI_API_KEY: z.string().min(1),
	OPENAI_SUMMARY_MODEL: z.string().default('gpt-4o-2024-08-06'),

	// Moss — knowledge + transcript indexing
	MOSS_PROJECT_ID: z.string().min(1),
	MOSS_PROJECT_KEY: z.string().min(1),

	// Supabase — service-role access for the worker
	SUPABASE_URL: z.string().url(),
	SUPABASE_SERVICE_ROLE_KEY: z.string().min(1)
});

export type ServerEnv = z.infer<typeof EnvSchema>;

let cached: ServerEnv | null = null;

/**
 * Load `.env` (once) and return the validated server environment.
 * Throws a readable error listing any missing/invalid variables.
 */
export function loadServerEnv(): ServerEnv {
	if (cached) return cached;
	loadDotenv();
	const parsed = EnvSchema.safeParse(process.env);
	if (!parsed.success) {
		const issues = parsed.error.issues
			.map((i) => `  - ${i.path.join('.')}: ${i.message}`)
			.join('\n');
		throw new Error(`Invalid/missing environment variables:\n${issues}`);
	}
	cached = parsed.data;
	return cached;
}
