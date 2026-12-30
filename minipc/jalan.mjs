#!/usr/bin/env node
// Dijalankan Task Scheduler di jam slot lantai ini (dibuat oleh pasang.mjs):  node jalan.mjs --putaran 08:30
// Slot lantai n mulai di jam putaran + (n - 1) x 5 menit, jadi lantai 1 tes paling dulu, lalu lantai 2, dan seterusnya.
// Percobaan 1. Kalau gagal di Connect, Login, atau Tes dan sisa waktu sampai menit ke-4,5 slot masih cukup, percobaan 2.
// Putaran sore (15:30) juga mengambil versi program terbaru sebelum WiFi diputus (lihat perbarui.mjs).
// Semua keluaran juga ditulis ke hasil/jalan.log.
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = dirname(fileURLToPath(import.meta.url));
const DATA = process.env.DATA_MINIPC || DIR;
if (existsSync(join(DIR, 'lantai.env'))) process.loadEnvFile(join(DIR, 'lantai.env'));
const argv = process.argv.slice(2), nilai = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
if (argv.includes('--periksa')) { console.log('ok'); process.exit(0); }
const PUTARAN = ['08:30', '12:00', '15:30'], LANGKAH = ['Connect', 'Login', 'Tes', 'Kirim', 'Logout', 'Disconnect'];
const MENIT = 60_000, BATAS = 270_000, SISA_MINIMAL = 150_000;
const WIB = 7 * 3_600_000, iso = (ms) => new Date(ms + WIB).toISOString().slice(0, 19) + '+07:00', jam = (ms) => iso(ms).slice(11, 16);
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));

mkdirSync(join(DATA, 'hasil'), { recursive: true });
const LOG = join(DATA, 'hasil', 'jalan.log');
const tulis = (s) => { process.stdout.write(s); appendFileSync(LOG, s); };

const lantai = Number(process.env.LANTAI), putaran = nilai('--putaran');
if (!Number.isInteger(lantai) || lantai < 1 || lantai > 16) { tulis('LANTAI di lantai.env belum diisi (1-16). Jalankan pasang.cmd.\n'); process.exit(2); }
if (!PUTARAN.includes(putaran)) { tulis(`--putaran harus salah satu dari ${PUTARAN.join(', ')}\n`); process.exit(2); }

const now = Date.now();
const slot = Date.parse(`${iso(now).slice(0, 10)}T${putaran}:00+07:00`) + (lantai - 1) * 5 * MENIT;
// Jam PC bisa sedikit lebih cepat dari jadwal. Tunggu sampai slot mulai, paling lama 2 menit.
if (slot > now && slot - now <= 2 * MENIT) await tidur(slot - now);

// Satu tes saja dalam satu waktu.
const KUNCI = join(DATA, 'hasil', 'jalan.lock');
if (existsSync(KUNCI) && Date.now() - statSync(KUNCI).mtimeMs < 10 * MENIT) { tulis(`[${iso(Date.now())}] Masih ada tes yang berjalan, yang ini dilewati.\n`); process.exit(3); }
writeFileSync(KUNCI, String(process.pid));

const lewat = [...argv.filter((a) => a === '--tanpa-pindah'), ...(putaran === '15:30' ? ['--perbarui'] : [])];
const coba = (n, awal) => new Promise((res) => {
	const p = spawn(process.execPath, [join(DIR, 'tes.mjs'), '--putaran', putaran, '--percobaan', String(n), ...(awal ? ['--awal', awal] : []), ...lewat], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
	p.stdout.on('data', (d) => tulis(String(d)));
	p.stderr.on('data', (d) => tulis(String(d)));
	p.on('close', (k) => res(k ?? 1));
});

tulis(`\n[${iso(Date.now())}] Lantai ${lantai}, putaran ${putaran}, slot ${jam(slot)} sampai ${jam(slot + 5 * MENIT)}\n`);
let kode = await coba(1);
if (kode >= 10 && kode <= 12) {
	const sisa = slot + BATAS - Date.now();
	if (sisa >= SISA_MINIMAL) { await tidur(5000); kode = await coba(2, LANGKAH[kode - 10]); }
	else tulis(`Percobaan 2 dilewati: sisa waktu slot ${Math.max(0, Math.round(sisa / 1000))} detik, perlu ${SISA_MINIMAL / 1000} detik.\n`);
}
try { unlinkSync(KUNCI); } catch {}
process.exit(kode);
