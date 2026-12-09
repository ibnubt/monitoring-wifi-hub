import { redirect } from '@sveltejs/kit';
import { logout } from '#lib/server/repo.js';
import type { RequestEvent } from './$types.js';
export const load = () => redirect(303, '/');
export const actions = {
	default({ cookies, locals }: RequestEvent) { if (locals.sid) logout(locals.sid); cookies.delete('sid', { path: '/' }); redirect(303, '/login'); }
};
