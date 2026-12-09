import { redirect } from '@sveltejs/kit';
import { PRODUKSI } from '#lib/server/db.js';
import { hariIni } from '#lib/server/repo.js';
import { SKENARIO, sim } from '#lib/server/sim.js';
import type { LayoutServerLoadEvent } from './$types.js';
export function load({ locals, url }: LayoutServerLoadEvent) {
	if (!locals.user) redirect(303, `/login?next=${encodeURIComponent(url.pathname + url.search)}`);
	return { user: locals.user, sim: sim(), demo: !PRODUKSI, skenario: SKENARIO, hariIni: hariIni() };
}
