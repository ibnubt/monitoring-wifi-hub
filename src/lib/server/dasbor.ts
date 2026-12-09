// Data halaman Ringkasan dan Per lantai.
import { LANTAI, PUTARAN, SLOT, TUNGGU, geser, mulaiHari, HARI } from '#lib/jadwal.js';
import { kejadian } from '#lib/status.js';
import type { Cell, Hasil, State } from '#lib/types.js';
import { all } from './db.js';
import { ambil, avg, batas, hariIni, harian, lantaiList, putaranAktif } from './repo.js';
import { sim } from './sim.js';

type CT = Cell & { tanggal: string };
const angka = (c: Cell[], k: 'unduh' | 'unggah' | 'sinyal') => avg(c.filter((x) => x.h && !x.h.gagal_di && x.h[k] != null).map((x) => x.h![k]!));
const persen = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
/** Rincian hasil satu lantai selama 30 hari: apa yang tercatat, tanpa menebak penyebab. Kejadian satu gedung tidak ikut dihitung. */
function rincian(cek: CT[], gagal: CT[]) {
	const lemah = cek.filter((c) => c.lemah).length, tes = gagal.filter((c) => c.jenis === 'tes').length, lp = gagal.filter((c) => c.jenis === 'lapor'), o: string[] = [];
	if (cek.length) o.push(`${cek.length} di bawah batas${lemah ? `, ${lemah === cek.length ? 'semuanya' : lemah} dengan sinyal lemah` : ''}`);
	if (tes) o.push(`${tes} tes tidak selesai`);
	if (lp.length) o.push(`${lp.length} laporan tidak masuk`);
	return o.join(' · ');
}
export function dasbor(t: string, minta?: string) {
	const kini = t === hariIni(), grid = harian(t), semua = ambil(geser(t, -29), t), b = batas();
	const perHari = new Map<string, CT[]>(), perPutaran = new Map<string, CT[]>();
	const tambah = (m: Map<string, CT[]>, k: string, c: CT) => (m.get(k) ?? m.set(k, []).get(k)!).push(c);
	for (const c of semua) { tambah(perHari, c.tanggal, c); tambah(perPutaran, `${c.tanggal}|${c.putaran}`, c); }
	const n = (c: Cell[], s: State) => c.filter((x) => x.state === s).length;
	const hari30 = Array.from({ length: 30 }, (_, i) => { const x = geser(t, i - 29), c = perHari.get(x) ?? []; return { t: x, ok: n(c, 'ok'), cek: n(c, 'cek'), gagal: n(c, 'gagal'), unduh: angka(c, 'unduh') }; });
	// Kejadian satu gedung dipisahkan dari masalah lantai.
	const gedung: { jenis: 'internet' | 'semua'; tanggal: string; putaran: string; n: number }[] = [], sisa: CT[] = [];
	for (const [k, c] of perPutaran) { const [tanggal, putaran] = k.split('|'), penuh = tanggal !== t || !grid[PUTARAN.indexOf(putaran as never)].some((x) => ['jalan', 'lapor', 'tunggu'].includes(x.state)), j = penuh ? kejadian(c) : null; if (j) gedung.push({ jenis: j, tanggal, putaran, n: j === 'internet' ? c.filter((x) => x.lambat).length : c.length }); sisa.push(...(j === 'semua' ? [] : j === 'internet' ? c.filter((x) => !x.lambat) : c)); }
	const masalah = LANTAI.map((l) => { const c = sisa.filter((x) => x.lantai === l), cek = c.filter((x) => x.state === 'cek'), gagal = c.filter((x) => x.state === 'gagal'); return { lantai: l, cek: cek.length, gagal: gagal.length, tes: semua.filter((x) => x.lantai === l).length, sebab: rincian(cek, gagal), hari: hari30.slice(-14).map((h) => { const z = (perHari.get(h.t) ?? []).filter((x) => x.lantai === l); return z.some((x) => x.state === 'gagal') ? 2 : z.some((x) => x.state === 'cek') ? 1 : z.length ? 0 : -1; }) }; }).filter((x) => x.cek + x.gagal >= 2).sort((a, z) => z.cek + z.gagal - a.cek - a.gagal || z.lantai - a.lantai);
	// Angka hari ini terhadap 7 hari sebelumnya. Pembandingnya hanya putaran yang sudah ada hari ini, karena tiap putaran punya kecepatan yang berbeda.
	const ini = perHari.get(t) ?? [], adaP = new Set(ini.map((c) => c.putaran)), tujuh = semua.filter((c) => c.tanggal < t && c.tanggal >= geser(t, -7) && adaP.has(c.putaran));
	const selesai = (c: Cell[]) => c.filter((x) => x.h && !x.h.gagal_di);
	const ukur = { ok: (c: Cell[]) => [n(c, 'ok'), c.length], unduh: (c: Cell[]) => [angka(c, 'unduh'), selesai(c).length], tepat: (c: Cell[]) => [c.filter((x) => x.h && !x.susulan).length, c.length], dua: (c: Cell[]) => [selesai(c).filter((x) => x.h!.percobaan > 1).length, c.length] } as Record<'ok' | 'unduh' | 'tepat' | 'dua', (c: Cell[]) => [number | null, number]>;
	const nilai = (k: keyof typeof ukur, c: Cell[]) => { const [a, b] = ukur[k](c); return k === 'unduh' ? a : persen(a ?? 0, b); };
	const kpi = (k: keyof typeof ukur) => { const [a, b] = ukur[k](ini); return { v: nilai(k, ini), a, jml: b, banding: nilai(k, tujuh), jejak: hari30.map((h) => nilai(k, perHari.get(h.t) ?? [])) }; };
	const putaran30 = PUTARAN.map((p) => { const c = semua.filter((x) => x.putaran === p && !gedung.some((g) => g.tanggal === x.tanggal && g.putaran === p)); return { p, unduh: angka(c, 'unduh'), unggah: angka(c, 'unggah'), ok: persen(n(c, 'ok'), c.length), tes: c.length }; });
	// Aktivitas hari itu dan hari sebelumnya: laporan masuk, dan laporan yang tidak masuk. Catatan yang menyusul diringkas per lantai.
	const akt: { at: number; l: number; p: string; s: State; jenis: string; u: number | null; ke: number; langkah: string | null; susul: string | null; g: number | null; kuat: boolean | null }[] = [], lalu = harian(geser(t, -1)), batasAkt = sim().aktif || !kini ? mulaiHari(t) + HARI : Math.max(Date.now(), ...grid.flat().map((c) => (c.h ? c.h.diterima : 0)));
	for (const h of all<Hasil>('select * from hasil where diterima between ? and ? order by diterima desc limit 120', mulaiHari(geser(t, -1)), batasAkt)) { const g = h.tanggal === t ? grid : h.tanggal === geser(t, -1) ? lalu : null, c = g?.[PUTARAN.indexOf(h.putaran as never)][h.lantai - 1]; akt.push({ at: h.diterima, l: h.lantai, p: h.putaran, s: c?.state ?? (h.gagal_di ? 'gagal' : 'ok'), jenis: !c || c.susulan ? 'susul' : 'masuk', u: h.unduh, ke: h.percobaan, langkah: h.gagal_di, susul: !c || c.susulan ? `${h.tanggal} ${h.putaran}` : null, g: h.unggah, kuat: h.sinyal === null ? null : h.sinyal >= b.sinyal }); }
	for (const k of [...grid, ...lalu]) for (const c of k) if (c.jenis === 'lapor') akt.push({ at: c.slot + SLOT + TUNGGU, l: c.lantai, p: c.putaran, s: 'gagal', jenis: 'tidak', u: null, ke: 0, langkah: null, susul: null, g: null, kuat: null });
	const aktif = sim().aktif && sim().tanggal === t ? sim().putaran : undefined;
	const putaran = aktif ?? (PUTARAN.includes(minta as never) ? minta! : putaranAktif(grid));
	// Rata-rata 7 hari sebelumnya pada putaran yang sedang dilihat, per lantai.
	const biasa = LANTAI.map((l) => { const c = semua.filter((x) => x.lantai === l && x.putaran === putaran && x.tanggal < t && x.tanggal >= geser(t, -7)); return { unduh: angka(c, 'unduh'), unggah: angka(c, 'unggah'), sinyal: angka(c, 'sinyal') }; });
	return { tanggal: t, grid, putaran, batas: b, hari30, masalah: masalah.slice(0, 6), gedung: gedung.sort((x, z) => (x.tanggal + x.putaran < z.tanggal + z.putaran ? 1 : -1)), kpi: { ok: kpi('ok'), unduh: kpi('unduh'), tepat: kpi('tepat'), dua: kpi('dua') }, biasa, putaran30, aktivitas: akt.sort((x, z) => z.at - x.at).slice(0, 60) };
}
export function tabel(t: string) {
	const grid = harian(t), semua = ambil(geser(t, -29), t), akhir = new Map(lantaiList().map((x) => [x.no, x.terakhir]));
	const hari = Array.from({ length: 14 }, (_, i) => geser(t, i - 13));
	return { tanggal: t, grid, batas: batas(), baris: LANTAI.map((l) => { const c = semua.filter((x) => x.lantai === l), n = (s: State) => c.filter((x) => x.state === s).length; return { l, jejak: hari.map((h) => angka(c.filter((x) => x.tanggal === h), 'unduh')), unduh: angka(c, 'unduh'), ok: persen(n('ok'), c.length), cek: n('cek'), gagal: n('gagal'), dua: c.filter((x) => x.h && !x.h.gagal_di && x.h.percobaan > 1).length, tes: c.length, terakhir: akhir.get(l) ?? null }; }) };
}
/** Detail satu lantai: riwayat 14 hari pada putaran itu, dan 10 tes terakhir. */
export function lantai(t: string, p: string, l: number) {
	const semua = ambil(geser(t, -29), t).filter((c) => c.lantai === l), sama = new Map(semua.filter((c) => c.putaran === p).map((c) => [c.tanggal, c.h?.unduh ?? null])), g = semua.filter((c) => c.tanggal < t);
	return { batas: batas(), riwayat: Array.from({ length: 14 }, (_, i) => geser(t, i - 13)).map((x) => [x, sama.get(x) ?? null] as [string, number | null]), biasa: { unduh: angka(g.filter((c) => c.putaran === p), 'unduh'), unggah: angka(g.filter((c) => c.putaran === p), 'unggah'), sinyal: angka(g.filter((c) => c.putaran === p), 'sinyal') }, ok: persen(semua.filter((c) => c.state === 'ok').length, semua.length), tes: semua.length, terakhir: [...semua].sort((a, b) => b.slot - a.slot).slice(0, 12).map((c) => ({ t: c.tanggal, p: c.putaran, s: c.state, u: c.h?.unduh ?? null, ke: c.h?.percobaan ?? 0, lemah: c.lemah, jenis: c.jenis })) };
}
