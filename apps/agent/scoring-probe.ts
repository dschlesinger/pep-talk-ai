/** Throwaway probe: time each scoring-pipeline step to find the hang. */
import 'dotenv/config';
import { insertPendingSession, finalizeSession, scoreSession } from '@pep/shared';

const USER_ID = '1e4a9132-3fad-4e4f-8e2a-daef9d15a1e2';

async function timed<T>(label: string, fn: () => Promise<T>): Promise<T> {
	const t0 = Date.now();
	try {
		const r = await fn();
		console.log(`OK   ${label}  (${Date.now() - t0}ms)`);
		return r;
	} catch (e) {
		console.log(`FAIL ${label}  (${Date.now() - t0}ms):`, e instanceof Error ? e.message : e);
		throw e;
	}
}

const transcript = [
	{ role: 'agent' as const, text: 'How are you feeling, one to ten?', at: Date.now() },
	{ role: 'user' as const, text: 'Like a four.', at: Date.now() },
	{ role: 'agent' as const, text: 'You shipped a folding pipeline — that is a four with a rocket on it.', at: Date.now() }
];

async function main() {
	const id = await timed('insertPendingSession', () =>
		insertPendingSession({
			userId: USER_ID,
			roomName: 'probe-room',
			startedAt: new Date().toISOString(),
			endedAt: new Date().toISOString(),
			transcript,
			mossSessionIndex: null
		})
	);
	const result = await timed('scoreSession (OpenAI)', () => scoreSession(transcript));
	console.log('   score:', JSON.stringify(result));
	await timed('finalizeSession', () => finalizeSession(id, result));
	console.log('PROBE ROW ID:', id);
}

main().then(
	() => process.exit(0),
	() => process.exit(1)
);
