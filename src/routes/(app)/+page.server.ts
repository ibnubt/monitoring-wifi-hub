import { validTgl } from '#lib/jadwal.js';
import { dasbor } from '#lib/server/dasbor.js';
import { need } from '#lib/server/guard.js';
import { hariIni, tanggalPertama, ingat } from '#lib/server/repo.js';
import type { PageServerLoadEvent } from './$types.js';
export function load({ url, locals }: PageServerLoadEvent) {
	need(locals);
	const q = url.searchParams.get('t'), hari = hariIni(), pertama = tanggalPertama();
	return { pertama, r: ingat(`d|${validTgl(q) && q <= hari && q >= pertama ? q : hari}|${url.searchParams.get('p') ?? ''}`, () => dasbor(validTgl(q) && q <= hari && q >= pertama ? q : hari, url.searchParams.get('p') ?? undefined)) };
}
