// Mode demo: mini PC tiruan. Semua hasil masuk lewat fungsi terima() yang sama dengan Receiver API.
import { HARI, LANTAI, MENIT, PUTARAN, TUNGGU, akhirPutaran, berikutMs, geser, rentang, slotMs } from '#lib/jadwal.js';
import type { Hasil, SimState } from '#lib/types.js';
import { PRODUKSI, all, db, get, run, setting, simpanSetting, tx } from './db.js';
import { aliran, broadcast } from './events.js';
import { hentikanRelay, mulaiRelay } from './relay.js';
import { hariIni, lupakanMulai, pantau, tersimulasi, terima } from './repo.js';

export const SKENARIO = { gagal: 'Lantai 7 diulang, lantai 5 tidak melapor', normal: 'Semua lantai normal', wifi: 'WiFi lantai 9 lemah', internet: 'Koneksi internet lambat', semua: 'Semua lantai tidak melapor' } as const;
export type Skenario = keyof typeof SKENARIO;

function acak(kunci: string) { let h = 2166136261; for (const c of kunci) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
const r1 = (n: number) => Math.round(n * 10) / 10;
/** Hasil satu slot. mode: ya = percobaan 1 berhasil, dua = percobaan 2 berhasil, tes = tes tidak selesai, lapor = tidak melapor (catatannya menyusul di slot berikutnya). */
function tiruan(t: string, p: string, n: number, skn: Skenario | 'alami', awal: string): { mode: 'ya' | 'dua' | 'tes' | 'lapor'; h: Hasil } {
	const a = acak(`${t}${p}${n}`), d = acak(`lantai${n}`);
	let sinyal = -46 - d() * 13 + (a() - 0.5) * 4, unduh = 92 + d() * 40 + (a() - 0.5) * 18, unggah = 44 + d() * 20 + (a() - 0.5) * 8, ping = 11 + d() * 8 + a() * 6;
	if (p === '12:00') unduh *= 0.86;
	const umur = Math.round((Date.parse(awal) - Date.parse(t)) / HARI);
	const lemah = (k: number) => { sinyal -= 22 * k; unduh *= 1 - 0.78 * k; unggah *= 1 - 0.72 * k; ping += 34 * k; }, lambat = () => { unduh = 14 + a() * 12; unggah = 5 + a() * 5; ping = 85 + a() * 60; };
	let mode: 'ya' | 'dua' | 'tes' | 'lapor' = 'ya';
	if (skn === 'alami') {
		if (n === 9 && umur <= 12) lemah(Math.min(1, (13 - umur) / 9) * 0.85);
		if (n === 4 && umur >= 40 && umur <= 46) lemah(0.8);
		if ((umur === 8 && p === '15:30') || (umur === 31 && p === '12:00')) lambat();
		const x = a(); if (x < (n === 8 ? 0.05 : 0.003)) mode = 'lapor'; else if (x < (n === 14 ? 0.05 : n === 8 ? 0.053 : 0.006)) mode = 'tes'; else if (x < 0.075) mode = 'dua';
		if (umur === 17 && p === '12:00') mode = 'lapor';
	} else { if (skn === 'wifi' && n === 9) lemah(0.85); if (skn === 'internet') lambat(); if (skn === 'gagal') mode = n === 5 ? 'lapor' : n === 7 ? 'dua' : 'ya'; if (skn === 'semua') mode = 'lapor'; }
	const slot = slotMs(t, p, n), w = slot + (mode === 'dua' ? 2.4 : 0.8) * MENIT + Math.round(a() * 30_000), kosong = mode === 'tes' || mode === 'lapor';
	return { mode, h: { tanggal: t, putaran: p, lantai: n, waktu: w, diterima: mode === 'lapor' ? berikutMs(t, p, n) + 2 * MENIT : w + 60_000, percobaan: mode === 'ya' ? 1 : 2, awal: mode === 'dua' ? 'Login' : null, sinyal: mode === 'lapor' ? null : Math.round(sinyal), ping: kosong ? null : r1(ping), unduh: kosong ? null : r1(unduh), unggah: kosong ? null : r1(unggah), gagal_di: mode === 'lapor' ? 'Login' : mode === 'tes' ? 'Tes' : null } };
}
const g = globalThis as unknown as { __sim?: SimState; __stop?: boolean; __tick?: ReturnType<typeof setInterval>; __siap?: boolean };
const KOSONG: SimState = { aktif: false, tanggal: '', putaran: '', lantai: 0, langkah: 0, gagal: false, percobaan: 1, jam: 0 };
export const sim = (): SimState => g.__sim ?? KOSONG;
const set = (x: Partial<SimState>) => { g.__sim = { ...sim(), ...x }; broadcast({ tipe: 'sim', sim: g.__sim }); };
const tidur = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Isi data contoh untuk slot yang sudah lewat dan belum punya hasil. Putaran yang disimulasikan tidak disentuh. */
function isi(dari: string, diam: boolean) {
	const awal = setting('awal') ?? hariIni(), now = Date.now();
	for (const t of rentang(dari, hariIni())) {
		const ada = new Set(all<{ k: string }>("select putaran || '|' || lantai k from hasil where tanggal = ?", t).map((x) => x.k)), skip = tersimulasi(t);
		for (const p of PUTARAN) if (!skip.includes(p)) for (const n of LANTAI) if (!ada.has(`${p}|${n}`)) { const { h } = tiruan(t, p, n, 'alami', awal); if (h.diterima <= now) terima(h, diam); }
	}
}
export function resetDemo() {
	if (PRODUKSI) return;
	g.__stop = true; g.__sim = KOSONG;
	tx(() => { db.exec("delete from hasil; update lantai set terakhir = null; delete from setting where k like 'sim_%';"); simpanSetting('awal', hariIni()); });
	lupakanMulai(); tx(() => isi(geser(hariIni(), -89), true)); lupakanMulai();
	pantau(false); set({}); broadcast({ tipe: 'data' });
}
export function mulai(putaran: string, skn: Skenario) {
	if (PRODUKSI || sim().aktif) return false;
	const t = hariIni(), awal = setting('awal') ?? t; g.__stop = false;
	run('delete from hasil where tanggal = ? and putaran = ?', t, putaran);
	simpanSetting(`sim_${t}`, JSON.stringify([...new Set([...tersimulasi(t), putaran])]));
	set({ aktif: true, tanggal: t, putaran, lantai: 0, langkah: 0, gagal: false, percobaan: 1, jam: slotMs(t, putaran, 1) }); pantau(false); broadcast({ tipe: 'data' });
	void (async () => {
		const cepat = skn === 'semua' ? 0.35 : 1;
		const coba = async (n: number, ke: 1 | 2, henti: number, h: Hasil | null) => {
			for (let k = 1; k <= 6; k++) {
				if (g.__stop) return;
				set({ lantai: n, langkah: k, gagal: henti === k, percobaan: ke, jam: slotMs(t, putaran, n) + (ke - 1) * 140_000 + (k - 1) * 22_000 });
				await tidur((k === 3 ? 420 : 150) * cepat);
				if (henti === k) { await tidur(450 * cepat); return; }
				if (k === 4 && h) terima(h);
			}
		};
		try {
			for (const n of LANTAI) {
				const { mode, h } = tiruan(t, putaran, n, skn, awal);
				if (mode === 'ya') await coba(n, 1, 0, h); else { await coba(n, 1, 2, null); if (g.__stop) return; await coba(n, 2, mode === 'dua' ? 0 : 2, mode === 'dua' ? h : null); }
				if (g.__stop) return;
				pantau();
			}
			set({ lantai: 0, langkah: 0, gagal: false, jam: akhirPutaran(t, putaran) + TUNGGU }); pantau();
		} finally {
			set({ ...KOSONG });
			if (g.__stop) { // dihentikan di tengah: putaran ini kembali ke data contoh, supaya lantai yang belum sempat dites tidak tampil gagal
				simpanSetting(`sim_${t}`, JSON.stringify(tersimulasi(t).filter((x) => x !== putaran)));
				tx(() => { run('delete from hasil where tanggal = ? and putaran = ?', t, putaran); isi(t, true); });
			}
			pantau(false); broadcast({ tipe: 'data' });
		}
	})();
	return true;
}
export const hentikan = () => { g.__stop = true; };
/** Saat server dimatikan: hentikan jadwal dan pengambilan dari perantara, tutup sambungan langsung, tutup database, lalu keluar. Tanpa ini proses lama tetap hidup dan terus menulis ke database. */
function siapkanBerhenti() {
	if (import.meta.env.DEV || g.__siap) return;
	g.__siap = true;
	const henti = () => { clearInterval(g.__tick); hentikanRelay(); g.__stop = true; for (const f of [...aliran]) f(); };
	process.once('SIGTERM', henti); process.once('SIGINT', henti);
	process.once('sveltekit:shutdown' as 'exit', () => { try { db.close(); } catch { /* sudah tertutup */ } process.exit(0); });
}
export function nyalakan() {
	if (g.__tick) clearInterval(g.__tick);
	if (!PRODUKSI) { if (!setting('awal')) resetDemo(); else { const last = get<{ t: string | null }>('select max(tanggal) t from hasil')?.t ?? hariIni(), min = geser(hariIni(), -89), dari = geser(last, -1); tx(() => isi(dari < min ? min : dari, true)); } }
	pantau(false); siapkanBerhenti(); mulaiRelay();
	g.__tick = setInterval(() => { try { if (sim().aktif) return; if (!PRODUKSI) isi(geser(hariIni(), -1), false); pantau(); } catch (e) { console.error('[jadwal]', e); } }, 5000);
}
