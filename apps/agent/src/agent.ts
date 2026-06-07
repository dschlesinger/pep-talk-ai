/**
 * Pep Talk AI — LiveKit voice agent worker.
 *
 * Runs as a long-lived worker that LiveKit dispatches into each session room.
 * Pipeline: Deepgram STT + minimax-compatible LLM + Cartesia TTS via LiveKit
 * Inference. On each call it loads the user's saved profile and injects it
 * straight into the agent's context, exposes a super-hype RPC trigger, captures
 * the transcript in memory, and on shutdown scores the session (OpenAI) and
 * persists it to Postgres.
 */
// Load .env before anything reads process.env (the LiveKit worker reads
// LIVEKIT_* at startup, before our entry() runs).
import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import {
	cli,
	defineAgent,
	inference,
	llm,
	voice,
	ServerOptions,
	type JobContext
} from '@livekit/agents';
import * as silero from '@livekit/agents-plugin-silero';
import * as openai from '@livekit/agents-plugin-openai';
import { z } from 'zod';
import {
	loadServerEnv,
	getProfile,
	scoreSession,
	insertPendingSession,
	finalizeSession,
	failSession,
	RPC_SUPER_HYPE,
	type TranscriptTurn
} from '@pep/shared';
import { GREETING_INSTRUCTIONS, buildHypeInstructions } from './prompts';

export const AGENT_NAME = 'pep-talk';

/** Extract the dispatched userId from the job metadata, if present. */
function readUserId(ctx: JobContext): string {
	try {
		return (JSON.parse(ctx.job.metadata || '{}') as { userId?: string }).userId ?? '';
	} catch {
		return '';
	}
}

export default defineAgent({
	// Load the VAD model once per worker process, before any job runs.
	prewarm: (proc) => {
		proc.userData.vad = silero.VAD.load();
	},

	entry: async (ctx: JobContext) => {
		const env = loadServerEnv();
		const vad = await (ctx.proc.userData.vad as Promise<silero.VAD>);
		const userId = readUserId(ctx);

		// Load the user's saved profile and inject it straight into Pep's context
		// (résumé + GitHub + LinkedIn). Knowledge-base indexing is bypassed for now,
		// so the whole background is given to the model up front rather than queried.
		let profileText: string | null = null;
		if (userId) {
			try {
				const profile = await getProfile(userId);
				profileText = profile?.profile_text ?? null;
			} catch (e) {
				console.error('[pep-talk] failed to load profile:', e);
			}
		}

		// The full transcript is captured in memory and persisted to Postgres below.
		const transcript: TranscriptTurn[] = [];
		const startedAt = new Date().toISOString();

		const recordTurn = (role: TranscriptTurn['role'], text: string) => {
			const clean = text.trim();
			if (!clean) return;
			transcript.push({ role, text: clean, at: Date.now() });
		};

		const agent = new voice.Agent({
			// The user's background is injected directly into the instructions, so Pep
			// already has every concrete fact in context — no lookup tool needed.
			instructions: buildHypeInstructions(profileText),
			tools: {
				super_hype: llm.tool({
					description:
						'Trigger a big celebratory UI effect when the user has a genuine breakthrough or sounds noticeably more confident. Use sparingly, for real moments.',
					parameters: z.object({
						reason: z.string().describe('Short, user-facing reason for the celebration.'),
						level: z.enum(['medium', 'high', 'max']).describe('How big the moment is.')
					}),
					execute: async ({ reason, level }) => {
						try {
							if (userId) {
								await ctx.room.localParticipant?.performRpc({
									destinationIdentity: userId,
									method: RPC_SUPER_HYPE,
									payload: JSON.stringify({ reason, level })
								});
							}
						} catch (e) {
							console.error('[pep-talk] super_hype RPC failed:', e);
						}
						return `Celebration triggered (${level}).`;
					}
				})
			}
		});

		const session = new voice.AgentSession({
			vad,
			stt: new inference.STT({ model: 'deepgram/nova-3', language: 'multi' }),
			tts: new inference.TTS({ model: 'cartesia/sonic-3' }),
			// minimax-compatible conversation LLM (OpenAI-compatible endpoint).
			llm: new openai.LLM({
				model: env.MINIMAX_MODEL,
				apiKey: env.MINIMAX_API_KEY,
				baseURL: env.MINIMAX_BASE_URL
			}),
			// Require a couple of words / a longer burst before treating speech as an
			// interruption. This stops brief blips (e.g. a sliver of the agent's own
			// audio echoed back through the user's mic) from cutting Pep off and making
			// him resume/repeat his greeting. The real echo defense is client-side echo
			// cancellation; if it still leaks on loudspeakers, add LiveKit Krisp BVC via
			// `inputOptions.noiseCancellation` in `session.start()` (paid LiveKit Cloud
			// add-on — see SETUP.md).
			turnHandling: {
				interruption: { minWords: 2, minDuration: 700 },
				// Disable preemptive generation. With it on, Pep starts generating a
				// reply on every interim user utterance; if that reply includes a tool
				// call (e.g. super_hype), a follow-up user barge-in can abort the turn
				// *before* the tool result is committed (leaving a dangling tool call:
				// "function call missing the corresponding function output"), which can
				// stall Pep mid-turn. Generating only after the turn is confirmed lets
				// the tool→speak step finish.
				preemptiveGeneration: { enabled: false }
			}
		});

		// Capture the transcript as it streams.
		session.on(voice.AgentSessionEventTypes.UserInputTranscribed, (ev) => {
			if (ev.isFinal) recordTurn('user', ev.transcript);
		});
		session.on(voice.AgentSessionEventTypes.ConversationItemAdded, (ev) => {
			const item = ev.item;
			if ('role' in item && item.role === 'assistant' && item.textContent) {
				recordTurn('agent', item.textContent);
			}
		});

		// Surface model failures. The framework retries recoverable errors, but a
		// run of unrecoverable STT/LLM/TTS errors (the count resets only once the
		// agent next speaks) makes AgentSession close itself with CloseReason.ERROR
		// — the call simply goes silent. Without these listeners that cause is
		// swallowed; log it (and the reason the session closes) so a mid-call death
		// is diagnosable instead of mysterious.
		session.on(voice.AgentSessionEventTypes.Error, (ev) => {
			// Log the whole event: `source` names the failing component (STT/LLM/TTS)
			// and `error` carries the cause (its `.recoverable` decides whether the
			// session retries or, once unrecoverable errors pile up, tears down).
			console.error('[pep-talk] session error:', ev);
		});
		// When the session closes (the user left, via closeOnDisconnect), end the job
		// promptly so its shutdown callbacks (scoring + persistence) run within a
		// second or two instead of waiting out the room's empty/departure grace period
		// (minutes on LiveKit Cloud), which would time out the client's result poll.
		// We do NOT use `deleteRoomOnClose` for this: deleting the room server-side
		// makes the later `room.disconnect()` in job teardown hang forever (no signal
		// connection to ack), so the shutdown callbacks never run and the session is
		// never saved. `ctx.shutdown()` triggers the same prompt teardown but leaves
		// the room intact, so disconnect completes and persistence actually executes.
		let shuttingDown = false;
		session.on(voice.AgentSessionEventTypes.Close, (ev) => {
			console.warn(`[pep-talk] session closed (reason=${ev.reason}):`, ev.error ?? '(no error)');
			if (!shuttingDown) {
				shuttingDown = true;
				ctx.shutdown('session closed');
			}
		});

		// On call end: persist the session immediately (status 'scoring'), then
		// score it and fill in the boost. Writing the row up front — before the
		// OpenAI scoring call — means the session shows up in History right away,
		// marked as in-progress, instead of only appearing once scoring finishes.
		ctx.addShutdownCallback(async () => {
			if (!userId || transcript.length === 0) return;
			let sessionId: string;
			try {
				sessionId = await insertPendingSession({
					userId,
					roomName: ctx.room.name ?? `pep-talk-${userId}`,
					startedAt,
					endedAt: new Date().toISOString(),
					transcript,
					mossSessionIndex: null
				});
			} catch (e) {
				console.error('[pep-talk] failed to persist session:', e);
				return;
			}
			try {
				const result = await scoreSession(transcript);
				await finalizeSession(sessionId, result);
				console.log(`[pep-talk] session scored ${result.hypeStart} -> ${result.hypeEnd}`);
			} catch (e) {
				console.error('[pep-talk] scoring failed; marking session failed:', e);
				await failSession(sessionId).catch((err) =>
					console.error('[pep-talk] failed to mark session failed:', err)
				);
			}
		});

		await ctx.connect();
		await session.start({
			agent,
			room: ctx.room,
			// Prompt job teardown after the user leaves is driven by `ctx.shutdown()` in
			// the session Close handler above — not by `deleteRoomOnClose`, which hangs
			// `room.disconnect()` and prevents scoring/persistence from ever running.
			// Emit Pep's transcript as soon as it's generated rather than streaming it
			// word-by-word in sync with TTS playback. Synced forwarding (the default)
			// makes the agent's text arrive *after* the user's fast STT, so a quick
			// reply renders above Pep's prompt and the bubbles end up out of order.
			outputOptions: { syncTranscription: false }
		});
		await session.generateReply({ instructions: GREETING_INSTRUCTIONS });
	}
});

cli.runApp(new ServerOptions({ agent: fileURLToPath(import.meta.url), agentName: AGENT_NAME }));
