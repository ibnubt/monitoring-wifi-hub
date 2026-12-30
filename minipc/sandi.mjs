// Password PLN Net yang berganti tiap bulan (khusus Windows). Polanya diisi sendiri lewat pasang.cmd dan disimpan
// terenkripsi di sandi.dat (DPAPI Windows): hanya bisa dibuka akun Windows yang sama di PC yang sama.
// Password dihitung dan dipasang oleh sandi.ps1. Password tidak pernah melewati program Node dan tidak ditulis ke log.
// Bentuk pola: {Bln} = Jan..Dec, {BLN} = JAN..DEC, {bln} = jan..dec, {MM} = 01..12, {YYYY} = 2027, {YY} = 27.
//
// Cara kerja. Windows memakai password yang terakhir berhasil (bulan "aktif"). Password baru hanya dicoba kalau
// password itu ditolak, artinya password akun sudah diganti. Password lama yang ditolak tidak menambah hitungan salah
// password di Active Directory, tetapi tebakan yang salah menambah. Karena satu akun dipakai banyak mini PC,
// tebakan dibatasi: satu kali sehari per mini PC, dan lantai bergiliran per putaran supaya tidak menumpuk.
import { execFile, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const DIR = dirname(fileURLToPath(import.meta.url));
export const BERKAS = join(DIR, 'sandi.dat');
const NAMA = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const PUTARAN = ['08:30', '12:00', '15:30'];
const WIB = 7 * 3_600_000;
const run = promisify(execFile);
const PS = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(DIR, 'sandi.ps1')];
// Nilai dikirim lewat environment, bukan argumen, supaya tidak terpotong tanda kutip dan tidak tampil di daftar proses.
const envPs = (o) => ({ ...process.env, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [`SANDI_${k}`, String(v ?? '')])) });

/** Dipakai hanya kalau sudah diatur dan lolos uji di pasang.cmd. */
export const siap = (E = process.env) => process.platform === 'win32' && E.SANDI_OTOMATIS === '1' && !!E.PLN_USER && existsSync(BERKAS);

/** Bulan WIB dalam bentuk YYYY-MM, digeser n bulan. */
export function bulan(ms, n = 0) {
	const d = new Date(ms + WIB);
	return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)).toISOString().slice(0, 7);
}
export const berikut = (b) => new Date(Date.UTC(Number(b.slice(0, 4)), Number(b.slice(5, 7)), 1)).toISOString().slice(0, 7);
export const label = (b) => `${NAMA[Number(b.slice(5, 7)) - 1]} ${b.slice(0, 4)}`;
export const giliran = (lantai) => PUTARAN[((Number(lantai) || 1) - 1) % 3];

/** Password bulan apa yang dicoba setelah password aktif ditolak. Hasil { bulan } atau { alasan } kalau belum boleh menebak.
 *  st = isi hasil/sandi.json: aktif (bulan yang terakhir berhasil), tebak { bulan, tanggal }, gagal (tebakan gagal sejak aktif). */
export function tebakan(st, ms, lantai, putaran) {
	const g = giliran(lantai);
	if (putaran !== g) return { alasan: `password bulan baru dicoba lantai ini saat putaran ${g}` };
	const hari = new Date(ms + WIB).toISOString().slice(0, 10);
	if (st.tebak?.tanggal === hari) return { alasan: `password ${label(st.tebak.bulan)} sudah dicoba hari ini, dicoba lagi besok` };
	const ini = bulan(ms), depan = bulan(ms, 1);
	// Biasanya bulan sesudah bulan aktif. Kalau ada bulan yang terlewat, bulan ini juga dicoba, bergantian per hari.
	const calon = [...new Set([st.aktif ? berikut(st.aktif) : ini, ini])].filter((b) => b !== st.aktif && b <= depan);
	if (!calon.length) return { alasan: 'tidak ada password bulan lain untuk dicoba' };
	return { bulan: calon[(st.gagal ?? 0) % calon.length] };
}

const fileStatus = (data) => join(data, 'hasil', 'sandi.json');
export function bacaStatus(data) { try { return JSON.parse(readFileSync(fileStatus(data), 'utf8')); } catch { return {}; } }
export function tulisStatus(data, st) { mkdirSync(join(data, 'hasil'), { recursive: true }); writeFileSync(fileStatus(data), JSON.stringify(st)); }

/** Memasang password bulan b ke profil WiFi untuk akun Windows ini. */
export async function pasangBulan(b, guid, profil, pengguna = process.env.PLN_USER) {
	if (!guid) throw new Error('GUID kartu WiFi tidak terbaca');
	try { await run('powershell.exe', PS, { env: envPs({ AKSI: 'pasang', BERKAS, BULAN: b, GUID: guid, PROFIL: profil, PENGGUNA: pengguna }), timeout: 60_000, windowsHide: true }); }
	catch (e) {
		const pesan = String(e.stderr || e.message).trim().split('\n')[0];
		throw new Error(`Password ${label(b)} tidak bisa dipasang: ${/running scripts is disabled|cannot be loaded/i.test(pesan) ? 'Windows melarang skrip PowerShell di PC ini' : pesan}`);
	}
}

/** Menanyakan pola (tidak tampil saat diketik) dan menyimpannya. true kalau tersimpan. Interaktif, dipakai pasang.mjs. */
export function simpanPola(ms = Date.now()) {
	return spawnSync('powershell.exe', PS, { env: envPs({ AKSI: 'simpan', BERKAS, BULAN: bulan(ms) }), stdio: 'inherit' }).status === 0;
}

/** Profil harus PEAP dengan MSCHAPv2 (login nama dan password), karena hanya bentuk itu yang bisa diisi sandi.ps1. */
export function cekProfil(teksXml) { return /EapCommon">\s*25\s*</.test(teksXml) && /<Type>\s*26\s*<\/Type>/.test(teksXml); }
