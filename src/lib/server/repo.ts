import { randomBytes } from 'node:crypto';
import { HARI, LANTAI, PUTARAN, SLOT, TUNGGU, akhirPutaran, berikutMs, geser, rentang, slotMs, tglWIB } from '#lib/jadwal.js';
import { nilai } from '#lib/status.js';
import type { Batas, Cell, Hasil, SimState, State, User } from '#lib/types.js';
import { all, cekPass, get, hashToken, run, setting, simpanSetting, tokenBaru } from './db.js';
import { broadcast, versi } from './events.js';

export const hariIni = () => tglWIB(Date.now());
// Jam untuk menilai satu putaran. Putaran yang disimulasikan memakai jam simulasi, putaran lain tetap jam sebenarnya.
const g = globalThis as unknown as { __sim?: SimState };
export const tersimulasi = (t: string): string[] => JSON.parse(setting(`sim_${t}`) ?? '[]');
function jamPutaran(t: string): (p: string) => number {
	const n = Date.now();
	if (t !== tglWIB(n)) return () => n;
	const s = g.__sim, sudah = tersimulasi(t);
	return (p) => (s?.aktif && s.tanggal === t && s.putaran === p ? s.jam : sudah.includes(p) ? Math.max(n, akhirPutaran(t, p) + TUNGGU) : n);
}

export const BATAS_AWAL: Batas = { unduh: 50, unggah: 20, sinyal: -67 };
export function batas(): Batas { try { return { ...BATAS_AWAL, ...JSON.parse(setting('batas') ?? '{}') }; } catch { return BATAS_AWAL; } }
export function simpanBatas(b: Batas) { simpanSetting('batas', JSON.stringify(b)); broadcast({ tipe: 'data' }); }

// ── Akun ─────────────────────────────────────────────────────────────────────
const DUMMY = `${'0'.repeat(16)}:${'0'.repeat(64)}`; // waktu jawab sama untuk username yang tidak ada
export function login(username: string, pass: string) {
	const u = get<User & { pass: string }>('select * from users where username = ?', username);
	if (!cekPass(pass, u?.pass ?? DUMMY) || !u) return null;
	const token = randomBytes(32).toString('base64url');
	run('delete from sessions where expires < ?', Date.now());
	run('insert into sessions values(?, ?, ?)', hashToken(token), u.id, Date.now() + 14 * HARI);
	return token;
}
export const sessionUser = (t: string) => get<User>('select u.id, u.username, u.nama from sessions s join users u on u.id = s.user_id where s.token = ? and s.expires > ?', hashToken(t), Date.now()) ?? null;
export const logout = (t: string) => { run('delete from sessions where token = ?', hashToken(t)); };
export function gantiSandi(u: User, sid: string, lama: string, hash: string) {
	const r = get<{ pass: string }>('select pass from users where id = ?', u.id);
	if (!r || !cekPass(lama, r.pass)) return false;
	run('update users set pass = ? where id = ?', hash, u.id); run('delete from sessions where user_id = ? and token <> ?', u.id, hashToken(sid)); return true;
}

// ── Status satu kotak ────────────────────────────────────────────────────────
/** Slot laporan pertama tiap lantai. Sebelum itu mini PC dianggap belum dipasang. */
let mulaiC: Map<number, number> | null = null;
export const lupakanMulai = () => { mulaiC = null; };
const mulaiLantai = () => (mulaiC ??= new Map(LANTAI.flatMap((l) => { const x = get<{ tanggal: string; putaran: string }>('select tanggal, putaran from hasil where lantai = ? order by tanggal, putaran limit 1', l); return x ? [[l, slotMs(x.tanggal, x.putaran, l)] as [number, number]] : []; })));
/** Simpan hasil hitungan halaman sampai data berubah, paling lama 2 detik (status ikut jam). */
const simpanan = new Map<string, { v: number; at: number; x: unknown }>();
export function ingat<T>(kunci: string, buat: () => T): T { const s = simpanan.get(kunci), n = Date.now(); if (s && s.v === versi.n && n - s.at < 2000) return s.x as T; const x = buat(); if (simpanan.size > 60) simpanan.clear(); simpanan.set(kunci, { v: versi.n, at: n, x }); return x; }
function buatCell(t: string, p: string, n: number, h: Hasil | undefined, b: Batas, now: number, mulai: Map<number, number>): Cell {
	const slot = slotMs(t, p, n), tutup = slot + SLOT + TUNGGU, susulan = !!h && h.diterima > tutup;
	const d: Cell = { lantai: n, putaran: p, slot, berikut: ((x) => (x > now ? x : 0))(berikutMs(t, p, n)), state: 'tunggu', jenis: '', alasan: '', h: h ?? null, susulan, lemah: false, lambat: false };
	if (h && !h.gagal_di) { const r = nilai(h, b); return { ...d, state: r.lemah || r.lambat ? 'cek' : 'ok', alasan: r.alasan, lemah: r.lemah, lambat: r.lambat }; }
	if (h && susulan) return { ...d, state: 'gagal', jenis: 'lapor', alasan: `Laporan tidak masuk sesuai jadwal. Catatan yang menyusul: tes berhenti di langkah ${h.gagal_di}.` };
	if (h) return { ...d, state: 'gagal', jenis: 'tes', alasan: `Tes tidak selesai, berhenti di langkah ${h.gagal_di}${h.percobaan > 1 ? ' setelah 2 percobaan' : ''}.` };
	const awal = mulai.get(n), state: State = awal === undefined ? 'nihil' : now < slot ? 'tunggu' : slot < awal ? 'nihil' : now < slot + SLOT ? 'jalan' : now < tutup ? 'lapor' : 'gagal';
	return { ...d, state, ...(state === 'gagal' ? { jenis: 'lapor' as const, alasan: 'Laporan tidak masuk. Penyebabnya belum diketahui, catatannya menyusul bersama laporan putaran berikutnya.' } : {}) };
}
export function harian(t: string): Cell[][] {
	const b = batas(), jam = jamPutaran(t), mulai = mulaiLantai(), m = new Map(all<Hasil>('select * from hasil where tanggal = ?', t).map((h) => [`${h.putaran}|${h.lantai}`, h]));
	return PUTARAN.map((p) => LANTAI.map((n) => buatCell(t, p, n, m.get(`${p}|${n}`), b, jam(p), mulai)));
}
export const tanggalPertama = () => get<{ t: string | null }>('select min(tanggal) t from hasil')?.t ?? hariIni();
export function putaranAktif(h: Cell[][]) { let r = 0; h.forEach((c, i) => { if (c.some((x) => x.state !== 'tunggu' && x.state !== 'nihil')) r = i; }); return PUTARAN[r]; }

// ── Menerima laporan ─────────────────────────────────────────────────────────
/** Laporan pertama disimpan. Laporan berikutnya hanya menggantikan bila yang tersimpan gagal, dan ini percobaan yang lebih akhir atau berhasil. */
export function terima(h: Hasil, diam = false): 'baru' | 'diperbarui' | 'ada' {
	const ada = get<Hasil>('select * from hasil where tanggal = ? and putaran = ? and lantai = ?', h.tanggal, h.putaran, h.lantai);
	if (ada && !(ada.gagal_di && (h.percobaan > ada.percobaan || (!h.gagal_di && h.percobaan === ada.percobaan)))) return 'ada';
	run('insert or replace into hasil values(?,?,?,?,?,?,?,?,?,?,?,?)', h.tanggal, h.putaran, h.lantai, h.waktu, h.diterima, h.percobaan, h.awal ?? ada?.gagal_di ?? null, h.sinyal, h.ping, h.unduh, h.unggah, h.gagal_di);
	if (mulaiC && (mulaiC.get(h.lantai) ?? Infinity) > slotMs(h.tanggal, h.putaran, h.lantai)) mulaiC = null;
	run('update lantai set terakhir = max(coalesce(terakhir, 0), ?) where no = ?', h.diterima, h.lantai);
	if (!diam) broadcast({ tipe: 'data' });
	return ada ? 'diperbarui' : 'baru';
}
/** Kabari browser saat status berubah karena waktu, misalnya laporan tidak masuk sampai batas tunggu. */
const tahu = new Map<string, State>();
export function pantau(kabar = true) {
	const t = hariIni();
	for (const k of tahu.keys()) if (!k.startsWith(t)) tahu.delete(k);
	let ubah = false;
	for (const kol of harian(t)) { const banyak = kol.filter((x) => x.jenis === 'lapor').length; for (const c of kol) {
		const k = `${t}|${c.putaran}|${c.lantai}`, lama = tahu.get(k);
		if (lama === c.state) continue;
		tahu.set(k, c.state);
		if (!lama || !kabar) continue;
		ubah = true;
		// Lebih dari tiga lantai tidak melapor: satu pemberitahuan, bukan satu per lantai.
		if (c.state === 'gagal' && c.jenis === 'lapor' && banyak > 3) { if (banyak === 4) broadcast({ tipe: 'data', text: `Lebih dari 3 lantai tidak melapor pada putaran ${c.putaran}.` }); }
		else if (c.state === 'gagal') broadcast({ tipe: 'data', text: `Lantai ${c.lantai} ${c.jenis === 'tes' ? 'gagal, tes tidak selesai' : 'gagal, laporan tidak masuk'} (putaran ${c.putaran})` });
	} }
	if (ubah) broadcast({ tipe: 'data' });
}

// ── Riwayat, perangkat ───────────────────────────────────────────────
export function ambil(dari: string, sampai: string) {
	const b = batas(), mulai = mulaiLantai(), m = new Map(all<Hasil>('select * from hasil where tanggal between ? and ?', dari, sampai).map((h) => [`${h.tanggal}|${h.putaran}|${h.lantai}`, h]));
	const out: (Cell & { tanggal: string })[] = [];
	for (const t of rentang(dari, sampai)) { const jam = jamPutaran(t); for (const p of PUTARAN) for (const l of LANTAI) { const c = buatCell(t, p, l, m.get(`${t}|${p}|${l}`), b, jam(p), mulai); if (['ok', 'cek', 'gagal'].includes(c.state)) out.push({ ...c, tanggal: t }); } }
	return out;
}
export const avg = (a: number[]) => (a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 : null);
export function riwayat(dari: string, sampai: string, lantai: number) {
	const cells = ambil(dari, sampai), hari = rentang(dari, sampai), TING: State[] = ['ok', 'cek', 'gagal'];
	const per = new Map<string, typeof cells>(); for (const c of cells) (per.get(c.tanggal) ?? per.set(c.tanggal, []).get(c.tanggal)!).push(c);
	const seri = (k: 'unduh' | 'sinyal', l: number) => hari.map((t) => avg((per.get(t) ?? []).filter((c) => (!l || c.lantai === l) && c.h?.[k] != null).map((c) => c.h![k]!)));
	const panas: [number, number, number][] = [];
	hari.forEach((t, x) => { for (const l of LANTAI) { const c = (per.get(t) ?? []).filter((z) => z.lantai === l); if (c.length) panas.push([x, l - 1, Math.max(...c.map((z) => TING.indexOf(z.state)))]); } });
	const peringkat = LANTAI.map((l) => { const c = cells.filter((x) => x.lantai === l), n = (s: State) => c.filter((x) => x.state === s).length; return { l, total: c.length, ok: n('ok'), cek: n('cek'), gagal: n('gagal'), unduh: avg(c.filter((x) => x.h?.unduh != null).map((x) => x.h!.unduh!)) }; }).filter((x) => x.total);
	const pilih = cells.filter((c) => !lantai || c.lantai === lantai), f = (s: State) => pilih.filter((c) => c.state === s).length, buruk = pilih.filter((c) => c.h?.unduh != null).sort((x, y) => x.h!.unduh! - y.h!.unduh!)[0];
	return { hari, panas, unduh: { gedung: seri('unduh', 0), lantai: lantai ? seri('unduh', lantai) : null }, sinyal: { gedung: seri('sinyal', 0), lantai: lantai ? seri('sinyal', lantai) : null }, total: pilih.length, ok: f('ok'), cek: f('cek'), gagal: f('gagal'), dua: pilih.filter((c) => c.h && !c.h.gagal_di && c.h.percobaan > 1).length, rata: avg(pilih.filter((c) => c.h?.unduh != null).map((c) => c.h!.unduh!)), buruk: buruk ? { tanggal: buruk.tanggal, putaran: buruk.putaran, lantai: buruk.lantai, u: buruk.h!.unduh! } : null, peringkat, batas: batas() };
}
export type LantaiPasang = { no: number; aktif: number; terakhir: number | null; ip_lan: string | null; ip_lan_at: number | null; ip_kirim: string | null; tolak: number };
export const lantaiList = () => all<LantaiPasang>("select no, token_hash <> '' aktif, terakhir, ip_lan, ip_lan_at, ip_kirim, (select count(*) from kiriman k where k.lantai = l.no and k.kode >= 400 and k.waktu > ?) tolak from lantai l order by no desc", Date.now() - HARI);
/** Kiriman dengan token tidak dikenal dalam 24 jam terakhir. */
export const tokenAsing = () => get<{ n: number }>('select count(*) n from kiriman where lantai is null and waktu > ?', Date.now() - HARI)?.n ?? 0;
let pangkas = 0;
/** Catatan setiap kiriman ke /api/hasil, diterima atau ditolak. Disimpan 90 hari. */
export function catatKiriman(lantai: number | null, ip: string, kode: number, pesan: string) {
	const n = Date.now();
	run('insert into kiriman values(?, ?, ?, ?, ?)', n, lantai, ip.slice(0, 64), kode, pesan.slice(0, 200));
	if (lantai && kode < 300) run('update lantai set ip_kirim = ? where no = ?', ip.slice(0, 64), lantai);
	if (n - pangkas > HARI) { pangkas = n; run('delete from kiriman where waktu < ?', n - 90 * HARI); }
}
export const catatIpLan = (lantai: number, ip: string) => run('update lantai set ip_lan = ?, ip_lan_at = ? where no = ?', ip, Date.now(), lantai);
export function buatToken(no: number) { const t = tokenBaru(); return run('update lantai set token_hash = ? where no = ?', hashToken(t), no).changes ? t : null; }
export const lantaiDariToken = (t: string) => get<{ no: number }>("select no from lantai where token_hash = ? and token_hash <> ''", hashToken(t))?.no;
/** Untuk laporan dari perantara: perantara hanya menyimpan hash SHA-256 token, sama seperti Hub. */
export const lantaiDariHash = (h: string) => (/^[0-9a-f]{64}$/.test(h) ? get<{ no: number }>("select no from lantai where token_hash = ? and token_hash <> ''", h)?.no : undefined);
