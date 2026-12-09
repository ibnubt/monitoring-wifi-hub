import { N_LANTAI, geser } from '#lib/jadwal.js';
import { need } from '#lib/server/guard.js';
import { hariIni, riwayat, ingat } from '#lib/server/repo.js';
import type { PageServerLoadEvent } from './$types.js';
export function load({ url, locals }: PageServerLoadEvent) {
	need(locals);
	const h = Number(url.searchParams.get('hari')), hari = [7, 30, 90].includes(h) ? h : 30, l = Number(url.searchParams.get('lantai')), lantai = Number.isInteger(l) && l >= 1 && l <= N_LANTAI ? l : 0;
	return { rentang: hari, lantai, dari: geser(hariIni(), 1 - hari), r: ingat(`r|${hari}|${lantai}|${hariIni()}`, () => riwayat(geser(hariIni(), 1 - hari), hariIni(), lantai)) };
}
