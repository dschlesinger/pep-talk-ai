/**
 * Look up the just-finished session by room name so the session page can show
 * an inline boost summary after the call ends. The agent worker scores and
 * persists the session in its shutdown callback a few seconds *after* the room
 * disconnects, so the client polls this endpoint until the row appears.
 */
import { json, error, type RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = async ({ url, locals: { supabase, user } }) => {
	if (!user) error(401, 'Not authenticated');

	const room = url.searchParams.get('room');
	if (!room) error(400, 'Missing room');

	// Owner-scoped read (RLS also enforces this). Newest match wins in the
	// unlikely case a room name is ever reused. The row is written as soon as the
	// call ends (status 'scoring'), so gate on 'complete' to return the boost only
	// once scoring has actually finished.
	const { data } = await supabase
		.from('sessions')
		.select('hype_start, hype_end, summary, highlights, status')
		.eq('user_id', user.id)
		.eq('room_name', room)
		.order('created_at', { ascending: false })
		.limit(1)
		.maybeSingle();

	// Not scored yet (no row, or still 'scoring') → null tells the client to keep
	// polling. 'failed' also returns null so the page falls back to its saved hint.
	if (!data || data.status !== 'complete') return json({ session: null });

	return json({
		session: {
			hypeStart: data.hype_start,
			hypeEnd: data.hype_end,
			summary: data.summary,
			highlights: data.highlights ?? []
		}
	});
};
