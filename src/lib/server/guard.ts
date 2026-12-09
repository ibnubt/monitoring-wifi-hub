import { redirect } from '@sveltejs/kit';
import type { User } from '#lib/types.js';
export function need(locals: App.Locals): User { if (!locals.user) redirect(303, '/login'); return locals.user; }
