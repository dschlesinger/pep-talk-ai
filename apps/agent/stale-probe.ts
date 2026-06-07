/** Reproduce the shutdown hang via the real cached admin client: read, idle, write. */
import 'dotenv/config';
import { getProfile, insertPendingSession } from '@pep/shared';

const USER_ID = '1e4a9132-3fad-4e4f-8e2a-daef9d15a1e2';
const IDLE_MS = 140_000;

async function race<T>(label: string, p: Promise<T>, timeoutMs: number) {
	const t0 = Date.now();
	try {
		await Promise.race([
			p,
			new Promise((_, rej) => setTimeout(() => rej(new Error(`TIMEOUT ${timeoutMs}ms`)), timeoutMs))
		]);
		console.log(`OK   ${label} (${Date.now() - t0}ms)`);
	} catch (e) {
		console.log(`HANG ${label} (${Date.now() - t0}ms):`, e instanceof Error ? e.message : e);
	}
}

async function main() {
	await race('getProfile (warms cached client)', getProfile(USER_ID), 20_000);
	console.log(`idling ${IDLE_MS / 1000}s so the keep-alive socket can go stale...`);
	await new Promise((r) => setTimeout(r, IDLE_MS));
	await race(
		'insertPendingSession after idle (reused cached client)',
		insertPendingSession({
			userId: USER_ID,
			roomName: 'stale-probe',
			startedAt: new Date().toISOString(),
			endedAt: new Date().toISOString(),
			transcript: [],
			mossSessionIndex: null
		}),
		30_000
	);
	process.exit(0);
}
main();
