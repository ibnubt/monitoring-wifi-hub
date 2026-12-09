import type { Batas, Cell, Hasil, State } from './types';
import { jamWIB, tglWIB } from './jadwal';
export const LABEL: Record<State, string> = { ok: 'OK', cek: 'Perlu dicek', gagal: 'Gagal', jalan: 'Sedang tes', lapor: 'Menunggu laporan', tunggu: 'Menunggu', nihil: 'Belum dipasang' };
/** Versi pendek untuk kotak di grid. */
export const PENDEK: Record<State, string> = { ...LABEL, lapor: 'Menunggu' };
const angka = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 0 });

/** Status satu hasil: dari kecepatan unduh, unggah, dan kuat sinyal. Ping dicatat di CSV, tidak menentukan status. */
export function nilai(h: Hasil, b: Batas) {
	const lemah = h.sinyal !== null && h.sinyal < b.sinyal, lambat = (h.unduh !== null && h.unduh < b.unduh) || (h.unggah !== null && h.unggah < b.unggah);
	const a = [h.unduh !== null && h.unduh < b.unduh ? `unduh ${angka(h.unduh)} Mbps (batas ${angka(b.unduh)})` : '', h.unggah !== null && h.unggah < b.unggah ? `unggah ${angka(h.unggah)} Mbps (batas ${angka(b.unggah)})` : '', lemah ? 'sinyal WiFi lemah' : ''].filter(Boolean).join(', ');
	return { lemah, lambat, alasan: a ? a[0].toUpperCase() + a.slice(1) + '.' : '' };
}
export const sebut = (l: number[]) => (l.length === 1 ? `lantai ${l[0]}` : `lantai ${l.slice(0, -1).join(', ')} dan ${l.at(-1)}`);
const besar = (s: string) => s[0].toUpperCase() + s.slice(1), no = (c: Cell[]) => c.map((x) => x.lantai);

/** Kejadian satu gedung, bukan masalah tiap lantai. Hanya dinilai setelah putaran selesai. */
export function kejadian(cells: Cell[]): 'internet' | 'semua' | null {
	const pasang = cells.filter((c) => c.state !== 'nihil'), akhir = pasang.filter((c) => c.state === 'ok' || c.state === 'cek' || c.state === 'gagal');
	if (pasang.length > 1 && akhir.length === pasang.length && akhir.every((c) => c.jenis === 'lapor')) return 'semua';
	const lambat = akhir.filter((c) => c.lambat);
	return lambat.length >= Math.max(3, akhir.length / 2) ? 'internet' : null;
}
/** Kalimat ringkas satu putaran: hanya yang tercatat, tanpa menebak penyebab. */
export function baca(cells: Cell[], sekarang: boolean): { ok: number; tes: number; pasang: number; isi: string[]; nada: 'baik' | 'cek' | 'netral' } {
	const f = (...s: State[]) => cells.filter((c) => s.includes(c.state));
	const ok = f('ok'), cek = f('cek'), gagal = f('gagal'), tes = ok.length + cek.length + gagal.length, pasang = cells.filter((c) => c.state !== 'nihil').length, d = { ok: ok.length, tes, pasang };
	if (!tes) return { ...d, isi: [pasang ? 'Hasil tes muncul di sini begitu mini PC lantai mengirim laporan.' : 'Mini PC lantai belum pernah mengirim laporan.'], nada: 'netral' };
	const lagi = (c: Cell[]) => { const b = c.map((x) => x.berikut).filter(Boolean); if (!sekarang || !b.length) return ''; const m = Math.min(...b); return ` Dites lagi ${c.length > 1 ? 'mulai ' : ''}${tglWIB(m) === tglWIB(c[0].slot) ? '' : 'besok '}pukul ${jamWIB(m)}.`; };
	const isi: string[] = [], k = kejadian(cells);
	if (k === 'semua') return { ...d, isi: [`Tidak ada laporan dari semua lantai pada putaran ini.${lagi(gagal)}`], nada: 'cek' };
	if (k === 'internet') isi.push(`${cek.filter((c) => c.lambat).length} lantai di bawah batas kecepatan pada putaran yang sama.`);
	else if (cek.length > 3) isi.push(`${besar(sebut(no(cek)))} di bawah batas.`);
	else for (const c of cek) isi.push(`Lantai ${c.lantai}: ${c.alasan.charAt(0).toLowerCase()}${c.alasan.slice(1)}`);
	const lp = gagal.filter((c) => c.jenis === 'lapor'), ts = gagal.filter((c) => c.jenis === 'tes');
	if (lp.length) isi.push(`${besar(sebut(no(lp)))}: laporan tidak masuk.${lagi(lp)}`);
	if (ts.length) isi.push(`${besar(sebut(no(ts)))}: tes tidak selesai.${lagi(ts)}`);
	if (!isi.length) isi.push(tes === pasang ? 'Kecepatan internet dan sinyal WiFi semua lantai di atas batas.' : 'Semua lantai yang sudah dites di atas batas.');
	return { ...d, isi, nada: cek.length + gagal.length ? 'cek' : 'baik' };
}

/** Status kotak ini seandainya dilihat pada jam T. Dipakai untuk memutar ulang satu hari. */
export function pada(c: Cell, T: number): Cell {
	const akhir = c.slot + 5 * 60_000, tutup = akhir + 5 * 60_000;
	if (c.state === 'nihil' || (c.h && c.h.diterima <= T)) return c;
	if (T < c.slot) return { ...c, state: 'tunggu', jenis: '', alasan: '', h: null, lemah: false, lambat: false, susulan: false };
	if (T < tutup) return { ...c, state: T < akhir ? 'jalan' : 'lapor', jenis: '', alasan: '', h: null, lemah: false, lambat: false, susulan: false };
	return { ...c, state: 'gagal', jenis: 'lapor', alasan: 'Laporan tidak masuk.', h: null, lemah: false, lambat: false, susulan: false };
}
/** Kekuatan sinyal 0-100 untuk digambar. Di layar tetap disebut Kuat atau Lemah. */
export const kuat = (dbm: number | null | undefined) => (dbm == null ? null : Math.max(0, Math.min(100, Math.round(((dbm + 90) / 50) * 100))));
