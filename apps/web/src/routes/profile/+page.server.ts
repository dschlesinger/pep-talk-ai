/** Load the signed-in user's current profile for the editor form. */
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals: { supabase, user } }) => {
	if (!user) return { profile: null };
	const { data } = await supabase
		.from('profiles')
		.select('linkedin_url, github_url, resume_path, profile_text, index_dirty')
		.eq('id', user.id)
		.single();
	return { profile: data };
};
