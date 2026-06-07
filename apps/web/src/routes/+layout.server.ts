/**
 * Root layout load (server): pass the validated session/user and the request
 * cookies down to the universal load in `+layout.ts`.
 */
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals: { session, user }, cookies }) => {
	return {
		session,
		user,
		cookies: cookies.getAll()
	};
};
