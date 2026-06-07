/**
 * Mint a LiveKit access token for the signed-in user and request that the
 * "pep-talk" agent be dispatched into a fresh room. The user id is carried in
 * the participant metadata so the agent can load that user's profile + Moss
 * index.
 */
import { json, error, type RequestHandler } from '@sveltejs/kit';
import { AccessToken } from 'livekit-server-sdk';
import { RoomAgentDispatch, RoomConfiguration } from '@livekit/protocol';
import { env } from '$env/dynamic/private';
import { AGENT_NAME } from '$lib/livekit';

export const POST: RequestHandler = async ({ locals }) => {
	const { user } = await locals.safeGetSession();
	if (!user) error(401, 'Not authenticated');

	const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = env;
	if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
		error(500, 'LiveKit is not configured');
	}

	const roomName = `pep-${user.id.slice(0, 8)}-${Date.now()}`;
	const metadata = JSON.stringify({ userId: user.id });

	const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
		identity: user.id,
		metadata,
		ttl: '20m'
	});
	at.addGrant({ roomJoin: true, room: roomName, canPublish: true, canSubscribe: true });
	at.roomConfig = new RoomConfiguration({
		agents: [new RoomAgentDispatch({ agentName: AGENT_NAME, metadata })]
	});

	return json({ serverUrl: LIVEKIT_URL, token: await at.toJwt(), roomName });
};
