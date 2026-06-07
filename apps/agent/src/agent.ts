/**
 * Pep Talk AI — LiveKit voice agent worker.
 *
 * Runs as a long-lived worker that LiveKit dispatches into each session room.
 * Pipeline: Deepgram STT + minimax LLM (OpenAI-compatible) + Cartesia TTS,
 * all via LiveKit Inference (single LiveKit key). Moss retrieval, the
 * super-hype tool, and end-of-call scoring are layered on in later phases.
 */
// Load .env before anything reads process.env (the LiveKit worker reads
// LIVEKIT_* at startup, before our entry() runs).
import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import {
	cli,
	defineAgent,
	inference,
	voice,
	ServerOptions,
	type JobContext
} from '@livekit/agents';
import * as silero from '@livekit/agents-plugin-silero';
import * as openai from '@livekit/agents-plugin-openai';
import { loadServerEnv } from '@pep/shared/env';
import { GREETING_INSTRUCTIONS, HYPE_INSTRUCTIONS } from './prompts';

export const AGENT_NAME = 'pep-talk';

/** The hype agent: instructions now, Moss-backed tools added in Phase 5. */
class PepAgent extends voice.Agent {
	constructor() {
		super({ instructions: HYPE_INSTRUCTIONS });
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

		const session = new voice.AgentSession({
			vad,
			stt: new inference.STT({ model: 'deepgram/nova-3', language: 'multi' }),
			tts: new inference.TTS({ model: 'cartesia/sonic-3' }),
			// minimax via the OpenAI-compatible endpoint.
			llm: new openai.LLM({
				model: env.MINIMAX_MODEL,
				apiKey: env.MINIMAX_API_KEY,
				baseURL: env.MINIMAX_BASE_URL
			})
		});

		await ctx.connect();
		await session.start({ agent: new PepAgent(), room: ctx.room });

		await session.generateReply({ instructions: GREETING_INSTRUCTIONS });
	}
});

cli.runApp(new ServerOptions({ agent: fileURLToPath(import.meta.url), agentName: AGENT_NAME }));
