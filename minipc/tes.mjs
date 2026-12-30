#!/usr/bin/env node
// Program tes WiFi untuk mini PC lantai (dan laptop untuk uji coba).
// Satu kali jalan = satu tes: Connect, Login, Tes, Kirim, Logout, Disconnect. Langkahnya sama dengan yang dicatat Hub.
// Jalan di macOS (uji coba laptop) dan Windows (mini PC), perlu Node.js 22 atau lebih baru, tanpa paket tambahan.
// Bagian WiFi dipisah per sistem operasi: wifi-mac.mjs dan wifi-windows.mjs. Sisanya sama.
// Password WiFi tidak pernah dibaca program ini. Password bulanan di Windows diurus sandi.mjs dan sandi.ps1.
//
//   node minipc/tes.mjs                  satu tes lengkap: pindah ke SSID di lantai.env, ukur, kirim, putus
//   node minipc/tes.mjs --tanpa-pindah   ukur di jaringan yang sedang dipakai, tanpa pindah dan tanpa putus
//   node minipc/tes.mjs --putaran 12:00  isi putaran laporan (bawaan: putaran terakhir yang sudah mulai hari ini)
//   --percobaan 2 --awal Login            percobaan ke-2 di slot yang sama (dipakai jalan.mjs)
//   --tetap-tersambung                    Windows: setelah diputus, WiFi disambung lagi (untuk mencoba di PC tanpa kabel LAN)
//   --perbarui                            sebelum diputus, ambil versi program terbaru dari cabang rilis (dipakai jalan.mjs sore)
//   --periksa                             hanya memeriksa program bisa dimuat, lalu keluar (dipakai perbarui.mjs)
// Kode keluar: 0 berhasil, 10 gagal di Connect, 11 Login, 12 Tes, 13 Kirim, 2 salah perintah.
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tesKecepatan } from './kecepatan.mjs';
import { perbarui, versi } from './perbarui.mjs';
import * as sandi from './sandi.mjs';

const DIR = dirname(fileURLToPath(import.meta.url));
// Folder hasil dan antrean. Bawaan: folder program ini. Uji otomatis memakai folder sementara.
const DATA = process.env.DATA_MINIPC || DIR;
const WIN = process.platform === 'win32';
if (!WIN && process.platform !== 'darwin') { console.error('Program ini untuk Windows (mini PC) dan macOS (uji coba).'); process.exit(2); }
const wifi = await import(WIN ? './wifi-windows.mjs' : './wifi-mac.mjs');

if (existsSync(join(DIR, 'lantai.env'))) process.loadEnvFile(join(DIR, 'lantai.env'));
const E = process.env;
const SSID = E.SSID || 'PLN Net';
const ENTERPRISE = (E.JENIS_LOGIN || '8021x') === '8021x';
const argv = process.argv.slice(2), ada = (k) => argv.includes(k), nilai = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const TANPA_PINDAH = ada('--tanpa-pindah');
// bawaan = kecepatan.mjs (tanpa program tambahan). ookla = program speedtest by Ookla.
const MESIN = (E.TES_KECEPATAN || 'bawaan').toLowerCase();
const PUTARAN = ['08:30', '12:00', '15:30'], BATAS_SLOT = 270_000, HARI = 86_400_000;
const LANGKAH = ['Connect', 'Login', 'Tes', 'Kirim', 'Logout', 'Disconnect'];
const PERCOBAAN = Number(nilai('--percobaan') ?? 1), AWAL = nilai('--awal') ?? null;
if (![1, 2].includes(PERCOBAAN) || (AWAL && !LANGKAH.includes(AWAL))) { console.error('--percobaan harus 1 atau 2, --awal salah satu dari ' + LANGKAH.join(', ')); process.exit(2); }
if (ada('--periksa')) { console.log('ok'); process.exit(0); }
const AKAR = join(DIR, '..');

const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const WIB = 7 * 3_600_000, iso = (ms) => new Date(ms + WIB).toISOString().slice(0, 19) + '+07:00';
const tgl = (ms) => iso(ms).slice(0, 10), jam = (ms) => iso(ms).slice(11, 16);
const satu = (x) => (x == null ? null : Math.round(x * 10) / 10);
const detik = (ms) => (ms / 1000).toFixed(1).replace('.', ',') + ' s';

/** Menjalankan program lain. stdin ditutup supaya program yang meminta jawaban langsung berhenti, tidak menggantung. */
function jalan(cmd, args, ms) {
	return new Promise((res, rej) => {
		let out = '', err = '';
		const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
		const t = setTimeout(() => p.kill(), ms);
		p.stdout.on('data', (d) => (out += d));
		p.stderr.on('data', (d) => (err += d));
		p.on('error', (e) => { clearTimeout(t); rej(e); });
		p.on('close', (kode, sinyal) => { clearTimeout(t); res({ kode, out, err, habis: sinyal != null }); });
	});
}

/** Cek internet tanpa portal: alamat ini menjawab 204 kalau internet terbuka. Portal login menjawab dengan pengalihan. */
function cekInternet() {
	return new Promise((res) => {
		const q = http.get('http://connectivitycheck.gstatic.com/generate_204', { agent: false, timeout: 5000 }, (r) => {
			r.resume();
			res({ ok: r.statusCode === 204, kode: r.statusCode, portal: r.headers.location ?? null });
		});
		q.on('timeout', () => q.destroy(new Error('tidak ada jawaban dalam 5 detik')));
		q.on('error', (e) => res({ ok: false, pesan: e.code || e.message }));
	});
}

async function tunggu(cek, ms, jeda = 2000) {
	let r;
	for (const t = Date.now(); Date.now() - t < ms; await tidur(jeda)) if ((r = await cek().catch((e) => ({ ok: false, pesan: e.message }))).ok) return r;
	return r;
}

function ipLan(nama) {
	const a = (nama && os.networkInterfaces()[nama]) || [];
	return a.find((x) => x.family === 'IPv4' && !x.internal)?.address ?? null;
}

/** Speedtest by Ookla (program speedtest). Lisensinya harus disetujui sendiri sekali dengan menjalankan speedtest di terminal. */
async function speedtestOokla() {
	const lokal = join(DIR, WIN ? 'speedtest.exe' : 'speedtest');
	const prog = E.SPEEDTEST || (existsSync(lokal) ? lokal : 'speedtest');
	let r;
	try { r = await jalan(prog, ['--format=json', '--progress=no'], 150_000); }
	catch (e) { throw new Error(e.code === 'ENOENT' ? `Program speedtest belum terpasang (${prog})` : e.message); }
	if (r.habis) throw new Error('Speedtest tidak selesai dalam 150 detik');
	const baris = (r.out + '\n' + r.err).split('\n').map((s) => { try { return JSON.parse(s); } catch { return null; } }).filter(Boolean);
	const h = baris.find((b) => b.type === 'result');
	if (!h) {
		const pesan = baris.find((b) => b.level === 'error')?.message || (r.out + r.err).trim().split('\n').pop() || `kode keluar ${r.kode}`;
		throw new Error(/licen[cs]e|gdpr|accept/i.test(r.out + r.err) ? 'Lisensi speedtest belum disetujui. Jalankan "speedtest" sekali di terminal dan ketik YES.' : `Speedtest gagal: ${pesan}`);
	}
	return { ping: h.ping?.latency, unduh: (h.download?.bandwidth * 8) / 1e6, unggah: (h.upload?.bandwidth * 8) / 1e6, server: [h.server?.name, h.server?.location].filter(Boolean).join(', '), url: h.result?.url ?? null };
}

/** Mengirim satu laporan ke perantara (Google Apps Script). Token ikut di dalam JSON karena Apps Script tidak bisa membaca header. */
async function kirimRelay(lap) {
	const res = await fetch(E.RELAY_URL, { method: 'POST', redirect: 'follow', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...lap, token: E.TOKEN }), signal: AbortSignal.timeout(30_000) });
	const teks = await res.text();
	let j; try { j = JSON.parse(teks); } catch { throw new Error(`jawaban bukan JSON (kode ${res.status})`); }
	if (!j.ok) throw new Error(j.pesan || 'perantara menolak');
}

const ANTREAN = join(DATA, 'antrean.json');
const bacaAntrean = () => { try { return JSON.parse(readFileSync(ANTREAN, 'utf8')); } catch { return []; } };

// ---------------------------------------------------------------- satu tes
const langkah = [];
async function jalankan(nama, fn) {
	const t0 = Date.now();
	try {
		const r = await fn();
		langkah.push({ langkah: nama, status: r?.lewat ? 'lewat' : 'ok', ms: Date.now() - t0, ket: r?.ket ?? r ?? '' });
		return true;
	} catch (e) {
		langkah.push({ langkah: nama, status: 'gagal', ms: Date.now() - t0, ket: e.message });
		return false;
	}
}

const mulai = Date.now();
const putaran = nilai('--putaran') ?? [...PUTARAN].reverse().find((p) => p <= jam(mulai)) ?? PUTARAN[0];
if (!PUTARAN.includes(putaran)) { console.error(`--putaran harus salah satu dari ${PUTARAN.join(', ')}`); process.exit(2); }
const nama = await wifi.antarmuka().catch(() => null);
const ukur = { sinyal_dbm: null, ping_ms: null, unduh_mbps: null, unggah_mbps: null };
let gagal_di = null, waktu = null, server = null;

if (TANPA_PINDAH) await jalankan('Connect', async () => {
	const i = await wifi.info().catch(() => ({}));
	return { lewat: true, ket: `Dilewati (--tanpa-pindah). Jaringan sekarang: ${i.ssid ?? (i.keamanan ? `${i.keamanan}, nama disembunyikan sistem` : 'tidak terbaca')}${i.bssid ? `, BSSID ${i.bssid}` : ''}` };
});
else if (!(await jalankan('Connect', async () => {
	const cocokFn = (i) => wifi.cocok(i, SSID, ENTERPRISE);
	const tunggu30 = () => tunggu(async () => { const i = await wifi.info(); return { ...i, ok: cocokFn(i) }; }, 30_000);
	const cara = await wifi.sambung(SSID, cocokFn);
	let i = await tunggu30(), sandiBaru = null;
	// Windows: kalau permintaan sambung terkirim tetapi tidak tersambung, password kemungkinan sudah diganti.
	if (!i?.ok && cara === 'diminta' && sandi.siap(E)) {
		const st = sandi.bacaStatus(DATA);
		const t = sandi.tebakan(st, mulai, E.LANTAI, putaran);
		if (!t.bulan) throw new Error(`Belum tersambung ke ${SSID} setelah 30 detik (password ${st.aktif ? sandi.label(st.aktif) : 'tersimpan'}). Password bulan lain tidak dicoba sekarang: ${t.alasan}.`);
		const guid = (await wifi.info()).guid;
		sandi.tulisStatus(DATA, { ...st, tebak: { bulan: t.bulan, tanggal: tgl(mulai) } });
		await sandi.pasangBulan(t.bulan, guid, SSID);
		await wifi.putus({}).catch(() => {});
		await wifi.sambung(SSID);
		i = await tunggu30();
		if (i?.ok) { sandi.tulisStatus(DATA, { aktif: t.bulan, tersimpan: tgl(mulai) }); sandiBaru = t.bulan; }
		else {
			sandi.tulisStatus(DATA, { ...st, tebak: { bulan: t.bulan, tanggal: tgl(mulai) }, gagal: (st.gagal ?? 0) + 1 });
			// Kembalikan password yang terakhir berhasil. Password lama yang ditolak tidak menambah hitungan salah password.
			if (st.aktif) await sandi.pasangBulan(st.aktif, guid, SSID).catch(() => {});
			throw new Error(`Belum tersambung ke ${SSID}. Password ${st.aktif ? sandi.label(st.aktif) : 'tersimpan'} dan ${sandi.label(t.bulan)} sama-sama tidak berhasil. Password baru dicoba lagi besok. Kalau password diganti di luar pola, jalankan pasang.cmd.`);
		}
	}
	if (!i?.ok) throw new Error(`Belum tersambung ke ${SSID} setelah 30 detik`);
	return `Tersambung ke ${i.ssid ?? SSID} (${i.keamanan})${i.bssid ? `, BSSID ${i.bssid}` : ''}, ${cara === 'otomatis' ? 'sistem bergabung sendiri' : 'atas perintah program'}${sandiBaru ? `, memakai password ${sandi.label(sandiBaru)}` : ''}`;
}))) gagal_di = 'Connect';

if (!gagal_di && !(await jalankan('Login', async () => {
	const r = await tunggu(cekInternet, 60_000);
	if (r?.ok) return `Internet terbuka tanpa halaman login, IP ${ipLan(nama) ?? '-'}`;
	throw new Error(r?.portal ? `Diarahkan ke halaman login: ${r.portal.slice(0, 80)}` : `Internet belum terbuka setelah 60 detik (IP ${ipLan(nama) ?? 'belum ada'}, ${r?.pesan ?? `kode ${r?.kode}`})`);
}))) gagal_di = 'Login';

if (!gagal_di && !(await jalankan('Tes', async () => {
	waktu = Date.now();
	let i = await wifi.info();
	if (!i.sinyal_dbm) { await tidur(2000); i = await wifi.info(); }
	ukur.sinyal_dbm = i.sinyal_dbm || null;
	const s = MESIN === 'ookla' ? await speedtestOokla() : await tesKecepatan().catch((e) => {
		Object.assign(ukur, { ping_ms: satu(e.sebagian?.ping), unduh_mbps: satu(e.sebagian?.unduh) });
		throw new Error(`Tes kecepatan gagal: ${e.message}${e.sebagian ? `. Sempat terukur: ping ${satu(e.sebagian.ping)} ms${e.sebagian.unduh ? `, unduh ${satu(e.sebagian.unduh)} Mbps` : ''}` : ''}`);
	});
	Object.assign(ukur, { ping_ms: satu(s.ping), unduh_mbps: satu(s.unduh), unggah_mbps: satu(s.unggah) });
	server = s.server;
	if (Object.values(ukur).some((v) => v == null)) throw new Error('Ada nilai yang tidak terbaca');
	return `Sinyal ${ukur.sinyal_dbm} dBm, ping ${ukur.ping_ms} ms, unduh ${ukur.unduh_mbps} Mbps, unggah ${ukur.unggah_mbps} Mbps (server ${s.server})`;
}))) gagal_di = 'Tes';

const VERSI = await versi(AKAR);
const laporan = { tanggal: tgl(mulai), putaran, percobaan: PERCOBAAN, ...(AWAL ? { percobaan_awal_gagal_di: AWAL } : {}), waktu: iso(waktu ?? mulai), ...ukur, ip_lan: ipLan(nama), gagal_di, ...(VERSI ? { versi: VERSI } : {}) };

const terkirim = await jalankan('Kirim', async () => {
	if (!E.RELAY_URL) return { lewat: true, ket: 'RELAY_URL di lantai.env masih kosong. Hasil hanya disimpan di folder hasil.' };
	// Laporan lebih dari 7 hari tidak diterima Hub, jadi dibuang dari antrean.
	const antrean = [...bacaAntrean().filter((l) => mulai - Date.parse(l.waktu) < 7 * HARI), laporan];
	// Token baru bisa dibuat setelah Hub jalan. Sampai itu, laporan menunggu di antrean dan terkirim setelah token diisi.
	if (!E.TOKEN) { writeFileSync(ANTREAN, JSON.stringify(antrean, null, 1)); return { lewat: true, ket: `TOKEN belum diisi. ${antrean.length} laporan menunggu di antrean, terkirim setelah token diisi lewat pasang.cmd.` }; }
	if (gagal_di === 'Connect' || gagal_di === 'Login') { writeFileSync(ANTREAN, JSON.stringify(antrean, null, 1)); return { lewat: true, ket: `Tidak ada internet. ${antrean.length} laporan menunggu di antrean, dikirim bersama tes berikutnya.` }; }
	let terkirim = 0;
	try { for (const l of antrean) { await kirimRelay(l); terkirim++; } }
	catch (e) {
		const sisa = antrean.slice(terkirim);
		const ini = sisa.find((l) => l === laporan);
		if (ini && !ini.gagal_di) ini.gagal_di = 'Kirim';
		writeFileSync(ANTREAN, JSON.stringify(sisa, null, 1));
		throw new Error(`Gagal mengirim (${e.message}). ${sisa.length} laporan menunggu di antrean.`);
	}
	writeFileSync(ANTREAN, '[]');
	return `${terkirim} laporan terkirim ke perantara`;
});
if (!terkirim && !gagal_di) gagal_di = 'Kirim';

await jalankan('Logout', async () => ({ lewat: true, ket: TANPA_PINDAH ? 'Dilewati (--tanpa-pindah)' : ENTERPRISE ? `Tidak perlu: login ${SSID} (802.1X) berakhir saat WiFi diputus` : 'Logout portal belum dibuat' }));

// Pembaruan program, hanya saat ada internet. Tidak dihitung sebagai langkah tes, jadi kegagalannya tidak masuk laporan.
if (ada('--perbarui')) await jalankan('Perbarui', async () => {
	// Hanya di mini PC. Di laptop pengembang, checkout -f akan membuang perubahan yang belum disimpan.
	if (!WIN) return { lewat: true, ket: 'Dilewati: pembaruan otomatis hanya untuk mini PC Windows' };
	if (gagal_di === 'Connect' || gagal_di === 'Login') return { lewat: true, ket: 'Dilewati: tidak ada internet' };
	if (Date.now() - mulai > 150_000) return { lewat: true, ket: 'Dilewati: sisa waktu slot tidak cukup' };
	return perbarui({ akar: AKAR, lantai: Number(E.LANTAI), data: DATA });
});

if (TANPA_PINDAH) await jalankan('Disconnect', async () => ({ lewat: true, ket: 'Dilewati (--tanpa-pindah)' }));
// Mac selalu disambung lagi (laptop dipakai sehari-hari). Mini PC Windows dibiarkan terputus sampai slot berikutnya.
else await jalankan('Disconnect', () => wifi.putus({ ssid: SSID, sudahCocok: (i) => wifi.cocok(i, SSID, ENTERPRISE), kembali: !WIN || ada('--tetap-tersambung') }));

// ---------------------------------------------------------------- catatan dan ringkasan
const total = Date.now() - mulai;
mkdirSync(join(DATA, 'hasil'), { recursive: true });
const berkas = join(DATA, 'hasil', `${tgl(mulai)}.jsonl`);
appendFileSync(berkas, JSON.stringify({ mulai: iso(mulai), ssid: SSID, sistem: process.platform, versi: VERSI, total_ms: total, server, langkah, laporan }) + '\n');

console.log(`\nTes WiFi ${TANPA_PINDAH ? '(jaringan yang sedang dipakai)' : SSID}${E.LANTAI ? `, lantai ${E.LANTAI}` : ''}  ${tgl(mulai)} ${iso(mulai).slice(11, 19)} WIB, putaran ${putaran}, percobaan ${PERCOBAAN}${VERSI ? `, versi ${VERSI}` : ''}\n`);
for (const l of langkah) console.log(`  ${l.langkah.padEnd(11)} ${l.status.padEnd(6)} ${(l.status === 'lewat' ? '' : detik(l.ms)).padStart(8)}  ${l.ket}`);
console.log(`\n  Total ${detik(total)} (batas satu slot 4 menit 30 detik${total > BATAS_SLOT ? ', TERLEWATI' : ''})`);
console.log(`  ${gagal_di ? `Gagal di ${gagal_di}` : 'Berhasil'}. Catatan lengkap: ${berkas}\n`);
process.exit(gagal_di ? 10 + LANGKAH.indexOf(gagal_di) : 0);
