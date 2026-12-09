import { N_LANTAI, PUTARAN, validTgl } from '#lib/jadwal.js';
import { tabel } from '#lib/server/dasbor.js';
import { need } from '#lib/server/guard.js';
import { hariIni, putaranAktif, tanggalPertama, ingat } from '#lib/server/repo.js';
import { sim } from '#lib/server/sim.js';
import type { PageServerLoadEvent } from './$types.js';
export function load({ url, locals }: PageServerLoadEvent) {
	need(locals);
	const q = url.searchParams.get('t'), p = url.searchParams.get('p'), l = Number(url.searchParams.get('l')), hari = hariIni(), pertama = tanggalPertama();
	const t = validTgl(q) && q <= hari && q >= pertama ? q : hari, r = ingat(`t|${t}`, () => tabel(t));
	return { pertama, r, pilih: Number.isInteger(l) && l >= 1 && l <= N_LANTAI ? l : 0, putaran: sim().aktif && sim().tanggal === r.tanggal ? sim().putaran : PUTARAN.includes(p as never) ? p! : putaranAktif(r.grid) };
}
