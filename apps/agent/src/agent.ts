/**
 * Pep Talk AI — LiveKit voice agent worker (entry point).
 *
 * Placeholder scaffold; the AgentSession (minimax LLM, Inference STT/TTS),
 * Moss integration, and tools are implemented in later phases.
 */
import { loadServerEnv } from '@pep/shared/env';

function main(): void {
	const env = loadServerEnv();
	console.log(`[pep-talk] agent scaffold ready (model=${env.MINIMAX_MODEL})`);
}

main();
