// Mengambil laporan mini PC dari perantara (Google Apps Script + Google Sheet, kodenya di relay/Code.gs).
// Hub hanya membuka koneksi keluar ke perantara tiap RELAY_JEDA detik (bawaan 60). Tidak ada yang masuk ke jaringan kantor.
// Jam terima di perantara dipakai sebagai jam laporan sampai, jadi jeda pengambilan tidak membuat laporan dianggap susulan.
// Nomor laporan terakhir yang sudah diambil disimpan di database, jadi setelah Hub mati atau internet putus, pengambilan lanjut dari situ.
import { setting, simpanSetting } from './db.js';
import { broadcast } from './events.js';
import { periksaLaporan, simpanLaporan } from './laporan.js';
import { catatKiriman, lantaiDariHash, pantau } from './repo.js';

const URL_ = process.env.RELAY_URL ?? '', KUNCI = process.env.RELAY_KUNCI ?? '';
const JEDA = Math.max(1, Number(process.env.RELAY_JEDA ?? 60) || 60) * 1000, BATAS_JAWAB = 30_000, KABARI = 10 * 60_000;
const IP = 'perantara';

export type StatusRelay = { aktif: boolean; jeda: number; terakhir: number | null; masuk: number; gagal: string; gagalSejak: number | null; dikabari: boolean };
type Baris = { id: number; waktu: number; token_sha256: string; isi: string };
type Jawab = { ok?: boolean; pesan?: string; baris?: Baris[]; lagi?: boolean };
const g = globalThis as unknown as { __relay?: { s: StatusRelay; timer?: ReturnType<typeof setTimeout>; ctrl?: AbortController; henti?: boolean } };
const r = (g.__relay ??= { s: { aktif: !!(URL_ && KUNCI), jeda: JEDA / 1000, terakhir: null, masuk: 0, gagal: '', gagalSejak: null, dikabari: false } });
export const statusRelay = (): StatusRelay => ({ ...r.s });

/** Satu baris dari perantara. true kalau laporan tersimpan. Penolakan dicatat di tabel kiriman, sama seperti /api/hasil. */
function proses(b: Baris): boolean {
	const lantai = lantaiDariHash(String(b.token_sha256 ?? '').replace(/^h/, '')), diterima = Number(b.waktu);
	if (!lantai) { catatKiriman(null, IP, 401, 'Token tidak dikenal'); return false; }
	if (!Number.isFinite(diterima)) { catatKiriman(lantai, IP, 400, 'Jam terima dari perantara tidak valid'); return false; }
	let d: unknown;
	try { d = JSON.parse(String(b.isi)); } catch { catatKiriman(lantai, IP, 400, 'Format JSON tidak valid'); return false; }
	const p = periksaLaporan(d, lantai, diterima);
	if (!p.ok) { catatKiriman(lantai, IP, p.kode, p.pesan); return false; }
	simpanLaporan(p, IP, true); return true;
}

async function ambilSekali(setelah: number): Promise<Jawab> {
	const u = new URL(URL_); u.searchParams.set('kunci', KUNCI); u.searchParams.set('setelah', String(setelah));
	r.ctrl = new AbortController();
	const t = setTimeout(() => r.ctrl?.abort(), BATAS_JAWAB);
	try {
		const res = await fetch(u, { signal: r.ctrl.signal, redirect: 'follow', headers: { accept: 'application/json' } }), teks = await res.text();
		try { return JSON.parse(teks) as Jawab; }
		catch { throw new Error(res.ok ? 'Jawaban perantara bukan JSON. Cek pengaturan Web App: "Who has access" harus Anyone.' : `Perantara menjawab kode ${res.status}`); }
	} finally { clearTimeout(t); }
}

/** Ambil semua laporan baru, paling banyak 20 halaman sekali jalan. Mengembalikan jumlah laporan yang tersimpan. */
async function ambil(): Promise<number> {
	let setelah = Number(setting('relay_setelah') ?? 0) || 0, masuk = 0;
	for (let hal = 0; hal < 20 && !r.henti; hal++) {
		const j = await ambilSekali(setelah);
		if (!j.ok) throw new Error(j.pesan || 'Perantara menolak permintaan');
		for (const b of j.baris ?? []) { if (proses(b)) masuk++; setelah = Math.max(setelah, Number(b.id) || 0); }
		simpanSetting('relay_setelah', String(setelah));
		if (!j.lagi) break;
	}
	return masuk;
}

function pesanGagal(e: unknown) {
	if (e instanceof Error && e.name === 'AbortError') return `Perantara tidak menjawab dalam ${BATAS_JAWAB / 1000} detik`;
	const sebab = (e as { cause?: { code?: string } })?.cause?.code;
	if (sebab) return `Tidak bisa menghubungi perantara (${sebab}). Cek internet PC Hub.`;
	return e instanceof Error ? e.message : String(e);
}

async function jalan() {
	try {
		const masuk = await ambil();
		if (r.s.dikabari) broadcast({ tipe: 'data', text: 'Pengambilan laporan dari perantara tersambung lagi.' });
		r.s = { ...r.s, terakhir: Date.now(), masuk: r.s.masuk + masuk, gagal: '', gagalSejak: null, dikabari: false };
		if (masuk) { pantau(); broadcast({ tipe: 'data' }); }
	} catch (e) {
		if (r.henti) return;
		const pesan = pesanGagal(e), sejak = r.s.gagalSejak ?? Date.now();
		if (pesan !== r.s.gagal) console.error(`[perantara] ${pesan}`);
		// Kabari layar sekali saja, kalau gagal terus lebih dari 10 menit. Lantai bisa tampak "laporan tidak masuk" karena ini.
		const kabari = !r.s.dikabari && Date.now() - sejak >= KABARI;
		if (kabari) broadcast({ tipe: 'data', text: 'Laporan belum bisa diambil dari perantara sejak 10 menit lalu. Lihat Pengaturan.' });
		r.s = { ...r.s, gagal: pesan, gagalSejak: sejak, dikabari: r.s.dikabari || kabari };
	} finally {
		if (!r.henti) r.timer = setTimeout(jalan, JEDA);
	}
}

export function mulaiRelay() { if (r.s.aktif && !r.timer && !r.henti) r.timer = setTimeout(jalan, 1000); }
export function hentikanRelay() { r.henti = true; clearTimeout(r.timer); r.ctrl?.abort(); }
