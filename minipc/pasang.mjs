// Pemasang mini PC lantai (Windows). Jalankan lewat pasang.cmd. Boleh diulang kapan saja, misalnya saat mini PC pindah lantai
// atau token diganti. Isian lama menjadi jawaban bawaan, jadi cukup tekan Enter untuk yang tidak berubah.
//   pasang.cmd         bertanya satu per satu
//   pasang.cmd 2       langsung lantai 2
//   pasang.cmd hapus   menghapus jadwal tes dari Task Scheduler dan pola password (sandi.dat)
import { execSync, execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import * as sandi from './sandi.mjs';
import * as wifi from './wifi-windows.mjs';

const DIR = dirname(fileURLToPath(import.meta.url)), ENV = join(DIR, 'lantai.env');
const DATA = process.env.DATA_MINIPC || DIR;
const PUTARAN = [['08:30', 'pagi'], ['12:00', 'siang'], ['15:30', 'sore']];
const namaTugas = (p) => `WiFi Tes ${p.replace(':', '')}`;
const tambahMenit = (hhmm, m) => { const t = Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3)) + m; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
const sh = (c) => { try { return execSync(c, { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return String(e.stdout ?? '') + String(e.stderr ?? ''); } };
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));

if (process.platform !== 'win32') { console.error('Pemasang ini untuk Windows (mini PC). Di Mac, jalankan langsung: node minipc/tes.mjs'); process.exit(2); }
const [mayor, minor] = process.versions.node.split('.').map(Number);
if (mayor < 22 || (mayor === 22 && minor < 13)) { console.error(`Node.js ${process.versions.node} terlalu lama. Perlu 22.13 atau lebih baru: winget install -e --id OpenJS.NodeJS.LTS`); process.exit(2); }

const arg = process.argv[2];
if (arg === 'hapus') {
	for (const [p] of PUTARAN) sh(`schtasks /Delete /F /TN "${namaTugas(p)}"`);
	rmSync(sandi.BERKAS, { force: true });
	console.log('Jadwal tes dan pola password dihapus. lantai.env dan folder hasil tidak dihapus.');
	process.exit(0);
}

const lama = existsSync(ENV) ? parseEnv(readFileSync(ENV, 'utf8')) : {};
let rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const tanya = async (q, bawaan) => (await rl.question(`${q}${bawaan ? ` [${bawaan}]` : ''}: `)).trim() || bawaan || '';

console.log('\nPemasang mini PC lantai. Tekan Enter untuk memakai isian dalam kurung.\n');
let lantai = arg && /^\d+$/.test(arg) ? Number(arg) : NaN;
while (!(lantai >= 1 && lantai <= 16)) {
	lantai = Number(await tanya('Nomor lantai mini PC ini (1-16)', lama.LANTAI));
	if (!(Number.isInteger(lantai) && lantai >= 1 && lantai <= 16)) { console.log('  Isi angka 1 sampai 16.'); lantai = NaN; }
}

let relay;
for (;;) {
	relay = await tanya('Web app URL perantara (berakhiran /exec, Enter = isi nanti)', lama.RELAY_URL);
	if (!relay || /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(relay)) break;
	console.log(relay.includes('googleusercontent')
		? '  Itu alamat halaman hasil, bukan Web app URL. Buka Apps Script > Deploy > Manage deployments, salin Web app URL.'
		: '  Bentuknya harus https://script.google.com/macros/s/.../exec');
}

const tokenBaru = await tanya(`Token lantai ${lantai} dari Pengaturan Hub (${lama.TOKEN ? 'Enter = tetap memakai token lama' : 'Enter = isi nanti'})`, '');
const token = tokenBaru || lama.TOKEN || '';
const ssid = await tanya('Nama WiFi yang dites', lama.SSID || 'PLN Net');

// Password bulanan. Pola diketik di jendela ini juga, setelah semua pertanyaan, oleh sandi.ps1 (tampil sebagai bintang).
const adaPola = existsSync(sandi.BERKAS), polaAktif = adaPola && lama.SANDI_OTOMATIS === '1';
const ketikPola = (await tanya(polaAktif ? 'Password bulanan otomatis sudah aktif. Ketik ulang pola password? (y/n)'
	: adaPola ? 'Pola password yang tersimpan belum lolos uji. Ketik ulang pola? (y/n)'
	: 'Atur password PLN Net bulanan otomatis? (y/n)', polaAktif ? 'n' : 'y')).toLowerCase() === 'y';
let akun = lama.PLN_USER || '';
if (ketikPola || polaAktif) while (!(akun = await tanya('Akun PLN Net (nama pengguna, sama seperti saat login WiFi)', lama.PLN_USER))) console.log('  Akun wajib diisi.');
rl.close();

let polaBaru = false;
if (ketikPola) {
	polaBaru = sandi.simpanPola();
	if (!polaBaru) console.log('  Pola tidak tersimpan. Password bulanan otomatis tidak aktif.');
}
const perluUji = polaBaru || (polaAktif && akun !== lama.PLN_USER);
let otomatis = polaAktif && !ketikPola && !perluUji;

const isi = {
	LANTAI: lantai, SSID: ssid, JENIS_LOGIN: lama.JENIS_LOGIN || '8021x', TES_KECEPATAN: lama.TES_KECEPATAN || 'bawaan',
	RELAY_URL: relay, TOKEN: token, ...(lama.SPEEDTEST ? { SPEEDTEST: lama.SPEEDTEST } : {}),
	...(akun ? { PLN_USER: akun } : {}),
};
const tulisEnv = () => writeFileSync(ENV, `# Dibuat oleh pasang.cmd. Jalankan pasang.cmd lagi untuk mengubah. Password tidak disimpan di sini.\n${Object.entries({ ...isi, SANDI_OTOMATIS: otomatis ? 1 : 0 }).map(([k, v]) => `${k}=${v}`).join('\n')}\n`);
tulisEnv();

// Pemeriksaan WiFi
console.log('\nMemeriksa...');
const masalah = [];
let profilAda = false;
const antarmuka = sh('netsh wlan show interfaces');
if (/location permission|izin lokasi/i.test(antarmuka)) masalah.push('Izin lokasi Windows mati. Nyalakan Settings > Privacy & security > Location: Location services dan Let desktop apps access your location.');
if (/["\r\n]/.test(ssid)) masalah.push('Nama WiFi tidak boleh berisi tanda kutip.');
else if (!sh(`netsh wlan show profiles name="${ssid}"`).includes(ssid) || /not found|tidak ditemukan/i.test(sh(`netsh wlan show profiles name="${ssid}"`))) {
	masalah.push(`Windows belum pernah tersambung ke ${ssid}. Gabung sekali lewat ikon WiFi (isi akun dan password, pilih Connect kalau ditanya sertifikat), lalu jalankan pasang.cmd lagi.`);
} else {
	profilAda = true;
	// Supaya Windows tidak tersambung sendiri di luar jam tes. Program yang menyambungkan saat slot.
	sh(`netsh wlan set profileparameter name="${ssid}" connectionmode=manual`);
	console.log(`  OK  Profil ${ssid} ada, diatur tersambung hanya saat tes`);
}
if (relay) {
	try {
		const j = await (await fetch(relay, { redirect: 'follow', signal: AbortSignal.timeout(20_000) })).json();
		if (j.ok === false && /Kunci Hub/.test(j.pesan ?? '')) console.log('  OK  Perantara menjawab');
		else masalah.push(`Perantara menjawab tidak seperti biasa: ${JSON.stringify(j).slice(0, 120)}`);
	} catch (e) {
		console.log(`  --  Perantara belum bisa dicek (${e.name === 'SyntaxError' ? 'jawaban bukan JSON. Cek "Who has access: Anyone"' : 'mungkin sedang tidak ada internet'})`);
	}
}
// Mini PC tidak boleh tidur, supaya jadwal tes tetap jalan.
sh('powercfg /change standby-timeout-ac 0');
sh('powercfg /change hibernate-timeout-ac 0');
console.log('  OK  Mode tidur dimatikan saat memakai listrik');

// Jadwal: satu tugas per putaran, di jam slot lantai ini. /IT = jalan saat akun ini sedang login (layar boleh terkunci).
const jadwal = [];
for (const [p, nama] of PUTARAN) {
	const mulai = tambahMenit(p, (lantai - 1) * 5);
	try {
		execFileSync('schtasks', ['/Create', '/F', '/SC', 'DAILY', '/ST', mulai, '/TN', namaTugas(p), '/TR', `"${process.execPath}" "${join(DIR, 'jalan.mjs')}" --putaran ${p}`, '/IT'], { stdio: 'pipe', windowsHide: true });
		jadwal.push(`  Tes ${nama.padEnd(6)} ${mulai} sampai ${tambahMenit(mulai, 5)}`);
	} catch (e) { masalah.push(`Gagal membuat jadwal ${p}: ${String(e.stderr || e.message).trim()}`); }
}

/** Memasang password bulan ini dari pola, lalu mencoba tersambung. null kalau berhasil, atau pesan masalahnya. */
async function ujiSandi() {
	const tmp = mkdtempSync(join(tmpdir(), 'wifi-profil-'));
	try {
		sh(`netsh wlan export profile name="${ssid}" folder="${tmp}"`);
		const f = readdirSync(tmp).find((x) => x.endsWith('.xml'));
		if (!f) return `Profil ${ssid} tidak bisa dibaca`;
		if (!sandi.cekProfil(readFileSync(join(tmp, f), 'utf8'))) return `Profil ${ssid} bukan PEAP dengan nama dan password, jadi password tidak bisa diisi program`;
	} finally { rmSync(tmp, { recursive: true, force: true }); }
	const guid = wifi.bacaInterfaces(sh('netsh wlan show interfaces')).guid;
	const b = sandi.bulan(Date.now());
	console.log(`\nMenguji password ${sandi.label(b)} dari pola. WiFi diputus lalu disambung lagi, paling lama sekitar 1 menit...`);
	try { await sandi.pasangBulan(b, guid, ssid, akun); } catch (e) { return e.message; }
	await wifi.putus({}).catch(() => {});
	try { await wifi.sambung(ssid); } catch (e) { return `WiFi tidak bisa disambungkan: ${e.message}`; }
	for (let t = Date.now(); Date.now() - t < 40_000; await tidur(2000)) {
		if (wifi.cocok(await wifi.info().catch(() => ({})), ssid)) {
			sandi.tulisStatus(DATA, { aktif: b, tersimpan: new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10) });
			return null;
		}
	}
	return `Password ${sandi.label(b)} hasil pola ditolak, atau WiFi tidak tersambung dalam 40 detik`;
}

let ketSandi = otomatis ? 'aktif' : 'tidak aktif';
if (perluUji && profilAda) {
	const salah = await ujiSandi();
	otomatis = !salah;
	tulisEnv();
	if (salah) {
		ketSandi = 'TIDAK aktif, uji gagal';
		masalah.push(`${salah}. Windows sekarang menyimpan password hasil pola itu. Klik ${ssid} di ikon WiFi dan isi password yang benar, lalu jalankan pasang.cmd lagi dan ketik ulang polanya. Jangan diulang lebih dari dua kali dalam 30 menit, supaya akun tidak terkunci.`);
	} else ketSandi = `aktif, password ${sandi.label(sandi.bulan(Date.now()))} berhasil`;
}

console.log(`\nLantai ${lantai} terpasang. Jadwal tes mini PC ini (WIB):\n${jadwal.join('\n')}`);
console.log(`  Perantara: ${relay ? 'terisi' : 'BELUM diisi, hasil hanya disimpan di mini PC'}. Token: ${token ? 'terisi' : 'BELUM diisi, laporan menunggu di mini PC dan terkirim setelah token diisi (paling lama 7 hari)'}.`);
console.log(`  Password bulanan otomatis: ${ketSandi}.${otomatis ? ` Password bulan baru dicoba saat putaran ${sandi.giliran(lantai)}, setelah password lama ditolak.` : ''}`);
console.log('  Token harus milik lantai yang sama, karena Hub menentukan lantai dari tokennya.');
console.log('  Biarkan akun Windows ini tetap login. Layar boleh terkunci, tetapi jangan sign out.');
if (masalah.length) console.log(`\nPerlu diperbaiki:\n${masalah.map((m) => `  - ${m}`).join('\n')}`);

rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const jawab = (await tanya(`\nJalankan satu tes sekarang? WiFi tersambung ke ${ssid}, lalu diputus di akhir. (y/n)`, 'n')).toLowerCase();
rl.close();
if (jawab === 'y') spawnSync(process.execPath, [join(DIR, 'tes.mjs')], { stdio: 'inherit' });
