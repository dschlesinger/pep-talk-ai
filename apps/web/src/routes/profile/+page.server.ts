/** Load the signed-in user's current profile for the editor form. */
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals: { supabase, user } }) => {
	if (!user) return { profile: null };
	// maybeSingle, not single: a missing profile row (trigger gap / OAuth edge
	// case) returns null here rather than a 406 the form then renders as empty.
	const { data } = await supabase
		.from('profiles')
		.select('github_url, resume_path, linkedin_pdf_path, profile_text, index_dirty')
		.eq('id', user.id)
		.maybeSingle();
	return { profile: data };
};
