/**
 * Shared domain types used by both the SvelteKit web app and the LiveKit agent
 * worker. This module is type-only and safe to import anywhere (no runtime deps).
 */

/** Identity of the RPC methods the agent invokes on the browser client. */
export const RPC_SUPER_HYPE = 'super_hype' as const;

/** Intensity buckets for the super-hype UI effect. */
export type HypeLevel = 'medium' | 'high' | 'max';

/** Payload sent from the agent to the browser when it fires the super-hype effect. */
export interface SuperHypePayload {
	/** Why the agent decided to celebrate (short, user-facing). */
	reason: string;
	/** How big the celebration should be. */
	level: HypeLevel;
}

/** A single turn of the spoken conversation, captured for transcript + scoring. */
export interface TranscriptTurn {
	role: 'user' | 'agent';
	text: string;
	/** Epoch milliseconds when the turn was finalized. */
	at: number;
}

/**
 * Structured result produced at the end of a session by the OpenAI summarizer.
 * `hypeStart`/`hypeEnd` are on a 1-10 scale and drive the "boost" display.
 */
export interface HypeResult {
	hypeStart: number;
	hypeEnd: number;
	highlights: string[];
	summary: string;
}

/** The combined, parsed profile context indexed into Moss and given to the LLM. */
export interface ProfileContext {
	linkedinUrl?: string | null;
	githubUrl?: string | null;
	/** LLM/Moss-ready text combining résumé, GitHub, and LinkedIn material. */
	profileText: string;
	/** Structured fragments (parser output, GitHub repos, etc.) for reference. */
	profileJson: Record<string, unknown>;
}
