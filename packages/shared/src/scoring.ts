/**
 * End-of-session scoring: ask OpenAI (structured output) to rate the user's
 * hype before/after and pull out highlights + a short summary. Uses a real
 * OpenAI model because minimax's OpenAI-compatible endpoint lacks JSON-schema
 * response_format; this is a deterministic structured call, not prompt-and-pray.
 */
import OpenAI from 'openai';
import { zodResponseFormat } from 'openai/helpers/zod';
import { z } from 'zod';
import { loadServerEnv } from './env';
import type { HypeResult, TranscriptTurn } from './types';

const HypeResultSchema = z.object({
	hypeStart: z.number().int().min(1).max(10),
	hypeEnd: z.number().int().min(1).max(10),
	highlights: z.array(z.string()),
	summary: z.string()
});

const SYSTEM_PROMPT = `You analyze a transcript of a pep-talk between a user and an AI hype agent named Pep.
Rate the user's confidence/energy ("hype") on a 1-10 scale at the START and END of the conversation,
based on their words and tone. Extract 2-4 short highlights (the moments or compliments that landed best)
and write a one or two sentence summary of their boost. If the transcript is too short to judge, make a
conservative estimate with hypeStart and hypeEnd close together.`;

/** Score a finished session's transcript into a structured HypeResult. */
export async function scoreSession(transcript: TranscriptTurn[]): Promise<HypeResult> {
	const env = loadServerEnv();
	const client = new OpenAI({ apiKey: env.OPENAI_API_KEY });

	const convo = transcript
		.map((t) => `${t.role === 'user' ? 'User' : 'Pep'}: ${t.text}`)
		.join('\n');

	const completion = await client.chat.completions.parse({
		model: env.OPENAI_SUMMARY_MODEL,
		messages: [
			{ role: 'system', content: SYSTEM_PROMPT },
			{ role: 'user', content: convo || '(no conversation took place)' }
		],
		response_format: zodResponseFormat(HypeResultSchema, 'hype_result')
	});

	const parsed = completion.choices[0]?.message.parsed;
	if (!parsed) throw new Error('OpenAI returned no structured hype result');
	return parsed;
}
