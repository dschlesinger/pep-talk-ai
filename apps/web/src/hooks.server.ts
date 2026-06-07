/**
 * Server hooks: attach a request-scoped Supabase client to `event.locals`,
 * expose a `safeGetSession` helper that validates the JWT, and guard
 * authenticated routes.
 */
import { createServerClient } from '@supabase/ssr';
import { type Handle, redirect } from '@sveltejs/kit';
import { sequence } from '@sveltejs/kit/hooks';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY } from '$env/static/public';
import type { Database } from '$lib/database.types';

/** Routes that require an authenticated user. */
const PROTECTED_PREFIXES = ['/profile', '/session', '/history'];

const supabase: Handle = async ({ event, resolve }) => {
	event.locals.supabase = createServerClient<Database>(
		PUBLIC_SUPABASE_URL,
		PUBLIC_SUPABASE_ANON_KEY,
		{
			cookies: {
				getAll: () => event.cookies.getAll(),
				setAll: (cookiesToSet) => {
					cookiesToSet.forEach(({ name, value, options }) => {
						event.cookies.set(name, value, { ...options, path: '/' });
					});
				}
			}
		}
	);

	/**
	 * Return the session only after validating its JWT with `getClaims()`.
	 * Avoids trusting the unverified cookie payload that `getSession()` returns.
	 */
	event.locals.safeGetSession = async () => {
		const {
			data: { session }
		} = await event.locals.supabase.auth.getSession();
		if (!session) return { session: null, user: null };

		const { data: claims, error } = await event.locals.supabase.auth.getClaims();
		if (error || !claims) return { session: null, user: null };

		return { session, user: session.user };
	};

	return resolve(event, {
		filterSerializedResponseHeaders(name) {
			return name === 'content-range' || name === 'x-supabase-api-version';
		}
	});
};

const authGuard: Handle = async ({ event, resolve }) => {
	const { session, user } = await event.locals.safeGetSession();
	event.locals.session = session;
	event.locals.user = user;

	const isProtected = PROTECTED_PREFIXES.some((p) => event.url.pathname.startsWith(p));
	if (isProtected && !session) {
		const redirectTo = encodeURIComponent(event.url.pathname + event.url.search);
		redirect(303, `/auth?redirectTo=${redirectTo}`);
	}

	// Keep authenticated users out of the auth page.
	if (event.url.pathname === '/auth' && session) {
		redirect(303, '/profile');
	}

	return resolve(event);
};

export const handle = sequence(supabase, authGuard);
