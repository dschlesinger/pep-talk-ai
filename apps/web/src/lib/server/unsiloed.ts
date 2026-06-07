/**
 * Parse an uploaded résumé into LLM-ready markdown via Unsiloed's async
 * document API: submit the file, poll the job, then flatten the segments.
 * Docs: https://docs.unsiloed.ai/api-reference/parser/parse-document
 */
const BASE_URL = 'https://prod.visionapi.unsiloed.ai';
const POLL_INTERVAL_MS = 2500;
const MAX_POLLS = 40; // ~100s ceiling

interface ParseSegment {
	markdown?: string;
	content?: string;
}
interface ParseChunk {
	segments?: ParseSegment[];
}
interface ParseStatusResponse {
	status: string;
	chunks?: ParseChunk[];
	message?: string;
}

export interface ParsedResume {
	text: string;
	json: Record<string, unknown>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Submit a document and return the async job id. */
async function submitParseJob(file: Blob, filename: string, apiKey: string): Promise<string> {
	const form = new FormData();
	form.append('file', file, filename);
	const res = await fetch(`${BASE_URL}/parse`, {
		method: 'POST',
		headers: { 'api-key': apiKey },
		body: form
	});
	if (!res.ok) {
		throw new Error(`Unsiloed submit failed (${res.status}): ${await res.text()}`);
	}
	const data = (await res.json()) as { job_id?: string };
	if (!data.job_id) throw new Error('Unsiloed did not return a job_id');
	return data.job_id;
}

/** Flatten chunk segments into a single markdown string. */
function flattenSegments(chunks: ParseChunk[]): string {
	const parts: string[] = [];
	for (const chunk of chunks) {
		for (const seg of chunk.segments ?? []) {
			const piece = seg.markdown ?? seg.content;
			if (piece) parts.push(piece);
		}
	}
	return parts.join('\n\n').trim();
}

/** Submit a résumé and poll until parsing succeeds; returns markdown + raw json. */
export async function parseResume(
	file: Blob,
	filename: string,
	apiKey: string
): Promise<ParsedResume> {
	const jobId = await submitParseJob(file, filename, apiKey);

	for (let i = 0; i < MAX_POLLS; i++) {
		await sleep(POLL_INTERVAL_MS);
		const res = await fetch(`${BASE_URL}/parse/${jobId}`, { headers: { 'api-key': apiKey } });
		if (!res.ok) continue;
		const data = (await res.json()) as ParseStatusResponse;
		const status = data.status?.toLowerCase();
		if (status === 'succeeded') {
			return {
				text: flattenSegments(data.chunks ?? []),
				json: data as unknown as Record<string, unknown>
			};
		}
		if (status === 'failed') {
			throw new Error(`Unsiloed parse failed: ${data.message ?? 'unknown error'}`);
		}
	}
	throw new Error('Unsiloed parse timed out');
}
