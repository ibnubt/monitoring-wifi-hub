import type { Handle } from '@sveltejs/kit/hooks';
import { sessionUser } from '#lib/server/repo.js';
import { nyalakan } from '#lib/server/sim.js';
nyalakan();

export const handle: Handle = async ({ event, resolve }) => {
	const sid = event.cookies.get('sid') ?? null;
	event.locals.sid = sid;
	event.locals.user = sid ? sessionUser(sid) : null;
	const r = await resolve(event);
	r.headers.set('X-Frame-Options', 'DENY');
	r.headers.set('X-Content-Type-Options', 'nosniff');
	r.headers.set('Referrer-Policy', 'same-origin');
	return r;
};
