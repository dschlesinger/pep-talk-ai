/**
 * Pep Talk AI — LiveKit voice agent worker.
 *
 * Runs as a long-lived worker that LiveKit dispatches into each session room.
 * Pipeline: Deepgram STT + minimax-compatible LLM + Cartesia TTS via LiveKit
 * Inference. On each call it loads the user's Moss knowledge index, exposes a
 * recall tool + a super-hype RPC trigger, streams the transcript into a Moss
 * session, and on shutdown scores the session (OpenAI) and persists it.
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
	getMossClient,
	ensureUserIndex,
	queryIndexText,
	openCallSession,
	getProfile,
	markIndexClean,
	scoreSession,
	insertSession,
	RPC_SUPER_HYPE,
	type TranscriptTurn
} from '@pep/shared';
import { GREETING_INSTRUCTIONS, HYPE_INSTRUCTIONS } from './prompts';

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
		const moss = getMossClient();

		// Build/refresh the user's knowledge index from their saved profile.
		let userIndex: string | null = null;
		if (userId) {
			try {
				const profile = await getProfile(userId);
				if (profile?.profile_text) {
					userIndex = await ensureUserIndex(moss, userId, profile.profile_text);
					await moss.loadIndex(userIndex);
					if (profile.index_dirty) await markIndexClean(userId);
				}
			} catch (e) {
				console.error('[pep-talk] failed to load profile/index:', e);
			}
		}

		// Open an in-memory session index to stream the transcript into.
		const callIndexName = `call-${userId || 'anon'}-${Date.now()}`;
		let callSession: Awaited<ReturnType<typeof openCallSession>> | null = null;
		try {
			callSession = await openCallSession(moss, callIndexName);
		} catch (e) {
			console.error('[pep-talk] failed to open call session:', e);
		}

		const transcript: TranscriptTurn[] = [];
		const startedAt = new Date().toISOString();

		const recordTurn = (role: TranscriptTurn['role'], text: string) => {
			const clean = text.trim();
			if (!clean) return;
			transcript.push({ role, text: clean, at: Date.now() });
			callSession
				?.addDocs([{ id: `turn-${transcript.length}`, text: `${role}: ${clean}` }])
				.catch(() => {});
		};

		const agent = new voice.Agent({
			instructions: HYPE_INSTRUCTIONS,
			tools: {
				recall_background: llm.tool({
					description:
						"Look up specific facts about the user's background (résumé, GitHub, LinkedIn) to make the hype concrete and personal.",
					parameters: z.object({
						query: z.string().describe('What to look up, e.g. "biggest projects" or "skills".')
					}),
					execute: async ({ query }) => {
						if (!userIndex) return 'No background is on file for this user.';
						try {
							const text = await queryIndexText(moss, userIndex, query, 3);
							return text || 'Nothing relevant found in their background.';
						} catch {
							return 'Background lookup is unavailable right now.';
						}
					}
				}),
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
			})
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

		// On call end: persist the Moss session, score the conversation, save it.
		ctx.addShutdownCallback(async () => {
			try {
				await callSession?.pushIndex();
			} catch (e) {
				console.error('[pep-talk] pushIndex failed:', e);
			}
			if (!userId || transcript.length === 0) return;
			try {
				const result = await scoreSession(transcript);
				await insertSession({
					...result,
					userId,
					roomName: ctx.room.name ?? callIndexName,
					startedAt,
					endedAt: new Date().toISOString(),
					transcript,
					mossSessionIndex: callIndexName
				});
				console.log(`[pep-talk] session scored ${result.hypeStart} -> ${result.hypeEnd}`);
			} catch (e) {
				console.error('[pep-talk] scoring/persist failed:', e);
			}
		});

		await ctx.connect();
		await session.start({ agent, room: ctx.room });
		await session.generateReply({ instructions: GREETING_INSTRUCTIONS });
	}
});

cli.runApp(new ServerOptions({ agent: fileURLToPath(import.meta.url), agentName: AGENT_NAME }));
