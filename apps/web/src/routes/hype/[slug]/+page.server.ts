/** Public hype card: load a shared session by slug (allowed by the public RLS policy). */
import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals: { supabase } }) => {
	const { data } = await supabase
		.from('sessions')
		.select('hype_start, hype_end, summary, highlights, created_at')
		.eq('share_slug', params.slug)
		.eq('is_public', true)
		.single();
	if (!data) error(404, 'Hype card not found');
	return { card: data };
};
