import { error, json } from '@sveltejs/kit';
import { N_LANTAI, PUTARAN, validTgl } from '#lib/jadwal.js';
import { need } from '#lib/server/guard.js';
import { lantai } from '#lib/server/dasbor.js';
import type { RequestEvent } from './$types.js';
export function GET({ url, locals }: RequestEvent) {
	need(locals);
	const t = url.searchParams.get('t'), p = url.searchParams.get('p') ?? '', l = Number(url.searchParams.get('l'));
	if (!validTgl(t) || !PUTARAN.includes(p as never) || !Number.isInteger(l) || l < 1 || l > N_LANTAI) error(400, 'Permintaan tidak sesuai');
	return json(lantai(t, p, l));
}
