/**
 * Moss helpers: build/refresh a per-user knowledge index from their profile,
 * query it for hype-relevant context, and open a live session index for the
 * call transcript.
 */
import { MossClient, SessionIndex, type DocumentInfo } from '@moss-dev/moss';
import { loadServerEnv } from './env';

/** Construct a Moss client from env credentials. */
export function getMossClient(): MossClient {
	const env = loadServerEnv();
	return new MossClient(env.MOSS_PROJECT_ID, env.MOSS_PROJECT_KEY);
}

/** Stable per-user knowledge index name. */
export function userIndexName(userId: string): string {
	return `user-knowledge-${userId}`;
}

/** Split combined profile text into one document per top-level "# " section. */
export function chunkProfile(profileText: string): DocumentInfo[] {
	const sections = profileText
		.split(/\n(?=# )/)
		.map((s) => s.trim())
		.filter(Boolean);
	const parts = sections.length > 0 ? sections : [profileText.trim()];
	return parts.map((text, i) => ({ id: `section-${i}`, text }));
}

/**
 * Ensure the user's knowledge index exists and reflects their latest profile.
 * Creates it if missing, otherwise upserts the documents. Returns the index name.
 */
export async function ensureUserIndex(
	client: MossClient,
	userId: string,
	profileText: string
): Promise<string> {
	const name = userIndexName(userId);
	const docs = chunkProfile(profileText);
	try {
		await client.getIndex(name);
		await client.addDocs(name, docs, { upsert: true });
	} catch {
		await client.createIndex(name, docs, { modelId: 'moss-minilm' });
	}
	return name;
}

/** Query an index and return the matching document texts joined for the LLM. */
export async function queryIndexText(
	client: MossClient,
	indexName: string,
	query: string,
	topK = 3
): Promise<string> {
	const result = await client.query(indexName, query, { topK });
	return result.docs.map((d) => d.text).join('\n\n');
}

/** Open a fresh in-memory session index for streaming the call transcript. */
export async function openCallSession(
	client: MossClient,
	callIndexName: string
): Promise<SessionIndex> {
	return client.session(callIndexName, 'moss-minilm');
}
