/** List the user's past sessions and expose a "share" action that publishes one. */
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals: { supabase, user } }) => {
	if (!user) return { sessions: [] };
	const { data } = await supabase
		.from('sessions')
		.select(
			'id, created_at, hype_start, hype_end, summary, highlights, transcript, is_public, share_slug'
		)
		.eq('user_id', user.id)
		.order('created_at', { ascending: false });
	return { sessions: data ?? [] };
};

export const actions: Actions = {
	share: async ({ request, locals: { supabase, user } }) => {
		if (!user) return fail(401, { message: 'Not authenticated' });
		const id = String((await request.formData()).get('id') ?? '');
		if (!id) return fail(400, { message: 'Missing session id' });

		// Reuse an existing slug if already shared; otherwise mint one.
		const { data: existing } = await supabase
			.from('sessions')
			.select('share_slug')
			.eq('id', id)
			.eq('user_id', user.id)
			.single();

		const slug = existing?.share_slug ?? crypto.randomUUID().replace(/-/g, '').slice(0, 10);
		const { error } = await supabase
			.from('sessions')
			.update({ is_public: true, share_slug: slug })
			.eq('id', id)
			.eq('user_id', user.id);
		if (error) return fail(500, { message: error.message });

		return { shared: true, id, slug };
	}
};
