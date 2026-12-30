// Uji program mini PC tanpa memindah WiFi: membaca contoh keluaran netsh Windows, lalu menjalankan tes.mjs --tanpa-pindah
// dengan speedtest tiruan dan perantara tiruan (berhasil, gagal masuk antrean, lalu antrean terkirim).
// Hasil dan antrean ditulis ke folder sementara, folder minipc tidak tersentuh. Jalan di macOS.
//   node minipc/uji-minipc.mjs
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bacaInterfaces } from './wifi-windows.mjs';

let lulus = 0, gagal = 0;
const cek = (nama, ok, info = '') => { ok ? lulus++ : gagal++; console.log(`${ok ? 'OK   ' : 'GAGAL'} ${nama}${ok ? '' : `  ->  ${info}`}`); };

// ---- netsh Windows
const win11 = `
There is 1 interface on the system:

    Name                   : Wi-Fi
    Description            : Intel(R) Wi-Fi 6E AX211 160MHz
    State                  : connected
    SSID                   : PLN Net
    AP BSSID               : 3c:a8:2a:11:22:33
    Band                   : 5 GHz
    Channel                : 60
    Network type           : Infrastructure
    Radio type             : 802.11ax
    Authentication         : WPA2-Enterprise
    Cipher                 : CCMP
    Connection mode        : Auto Connect
    Receive rate (Mbps)    : 573.5
    Transmit rate (Mbps)   : 573.5
    Signal                 : 84%
    Rssi                   : -58
    Profile                : PLN Net
`;
let i = bacaInterfaces(win11);
cek('netsh Windows 11: SSID, BSSID, Rssi, Enterprise', i.ssid === 'PLN Net' && i.bssid === '3c:a8:2a:11:22:33' && i.sinyal_dbm === -58 && i.enterprise && i.nama === 'Wi-Fi', JSON.stringify(i));
i = bacaInterfaces(win11.replace(/^\s*Rssi.*$/m, '').replace('AP BSSID', 'BSSID'));
cek('netsh tanpa Rssi: 84% dibaca -58 dBm', i.sinyal_dbm === -58 && i.bssid === '3c:a8:2a:11:22:33', JSON.stringify(i));
i = bacaInterfaces(win11.replace('Name    ', 'Nama    ').replace('Signal  ', 'Sinyal  ').replace('Authentication', 'Autentikasi   ').replace(/^\s*Rssi.*$/m, ''));
cek('netsh berlabel Indonesia', i.nama === 'Wi-Fi' && i.sinyal_dbm === -58 && i.enterprise, JSON.stringify(i));
i = bacaInterfaces(win11.replace('State                  : connected', 'State                  : authenticating'));
cek('netsh masih login 802.1X: belum dianggap tersambung', !i.tersambung && i.ssid === 'PLN Net', JSON.stringify(i));
i = bacaInterfaces(win11.replace(/\n/g, '\r\n'));
cek('netsh dengan akhir baris Windows (CRLF)', i.tersambung && i.ssid === 'PLN Net' && i.sinyal_dbm === -58, JSON.stringify(i));
i = bacaInterfaces(`\n    Name                   : Wi-Fi\n    State                  : disconnected\n    Radio status           : Hardware On\n`);
cek('netsh tidak tersambung', !i.tersambung && i.ssid === null && i.sinyal_dbm === null, JSON.stringify(i));

// ---- tes.mjs dengan tiruan
const dir = mkdtempSync(join(tmpdir(), 'minipc-uji-'));
const st = join(dir, 'speedtest');
writeFileSync(st, `#!/bin/sh\necho '{"type":"result","ping":{"latency":12.34},"download":{"bandwidth":12500000},"upload":{"bandwidth":5000000},"server":{"name":"Uji","location":"Jakarta"}}'\n`);
chmodSync(st, 0o755);
const terima = [];
let jawabGagal = false;
const relay = http.createServer((q, r) => {
	let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => {
		if (jawabGagal) { r.writeHead(500); return r.end('error'); }
		terima.push(JSON.parse(b)); r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify({ ok: true, id: terima.length }));
	});
});
await new Promise((r) => relay.listen(0, '127.0.0.1', r));
const TES = fileURLToPath(new URL('tes.mjs', import.meta.url));
const env = { ...process.env, DATA_MINIPC: dir, TES_KECEPATAN: 'ookla', SPEEDTEST: st, RELAY_URL: `http://127.0.0.1:${relay.address().port}/exec`, TOKEN: 'token-uji-1234567890' };
const jalan = () => new Promise((res) => {
	// spawnSync tidak bisa dipakai karena perantara tiruan jalan di proses ini.
	import('node:child_process').then(({ spawn }) => {
		const p = spawn(process.execPath, [TES, '--tanpa-pindah', '--putaran', '08:30'], { env }); let o = '';
		p.stdout.on('data', (d) => (o += d)); p.stderr.on('data', (d) => (o += d)); p.on('close', (kode) => res({ kode, o }));
	});
});
const antrean = () => JSON.parse(readFileSync(join(dir, 'antrean.json'), 'utf8'));

const tanpaToken = { ...env, TOKEN: '' };
let r = await new Promise((res) => import('node:child_process').then(({ spawn }) => {
	const p = spawn(process.execPath, [TES, '--tanpa-pindah', '--putaran', '08:30'], { env: tanpaToken }); let o = '';
	p.stdout.on('data', (d) => (o += d)); p.on('close', (kode) => res({ kode, o }));
}));
cek('token kosong: tidak mengirim, laporan menunggu di antrean', r.kode === 0 && terima.length === 0 && antrean().length === 1 && /TOKEN belum diisi/.test(r.o), r.o);
r = await jalan();
cek('setelah token diisi: antrean lama ikut terkirim', terima.length === 2 && terima.every((x) => x.token === env.TOKEN), JSON.stringify(terima));
terima.splice(0, 1);
const l = terima[0];
cek('tes berhasil, exit 0', r.kode === 0, r.o);
cek('laporan terkirim dengan token', terima.length === 1 && l.token === env.TOKEN, JSON.stringify(terima));
cek('angka dari speedtest: ping 12.3, unduh 100, unggah 40', l?.ping_ms === 12.3 && l?.unduh_mbps === 100 && l?.unggah_mbps === 40, JSON.stringify(l));
cek('sinyal terbaca dari Mac (negatif)', l?.sinyal_dbm < 0, JSON.stringify(l));
cek('bentuk laporan sesuai Hub', l && /^\d{4}-\d\d-\d\d$/.test(l.tanggal) && l.putaran === '08:30' && l.percobaan === 1 && l.waktu.startsWith(l.tanggal + 'T') && l.waktu.endsWith('+07:00') && l.gagal_di === null && typeof l.ip_lan === 'string', JSON.stringify(l));
cek('antrean kosong', antrean().length === 0, JSON.stringify(antrean()));

jawabGagal = true; r = await jalan();
cek('perantara error: kode 13, laporan di antrean dengan gagal_di Kirim', r.kode === 13 && antrean().length === 1 && antrean()[0].gagal_di === 'Kirim', r.o);

jawabGagal = false; r = await jalan();
cek('tes berikutnya mengirim antrean dulu, lalu laporan baru', r.kode === 0 && terima.length === 3 && terima[1].gagal_di === 'Kirim' && terima[2].gagal_di === null && antrean().length === 0, JSON.stringify(terima.map((x) => x.gagal_di)));

writeFileSync(st, `#!/bin/sh\necho 'Do you accept the license? [type YES to accept]:'\nexit 1\n`);
r = await jalan();
cek('lisensi speedtest belum disetujui: kode 12, pesan jelas', r.kode === 12 && /Lisensi speedtest belum disetujui/.test(r.o) && terima.at(-1).gagal_di === 'Tes' && terima.at(-1).sinyal_dbm < 0, r.o);
cek('catatan harian berisi 5 tes', readFileSync(join(dir, 'hasil', `${l.tanggal}.jsonl`), 'utf8').trim().split('\n').length === 5);

// jalan.mjs: tanpa LANTAI berhenti dengan pesan jelas; dengan LANTAI menjalankan tes dan menulis jalan.log.
const jalanMjs = fileURLToPath(new URL('jalan.mjs', import.meta.url));
const jalankanJalan = (lantai) => new Promise((res) => import('node:child_process').then(({ spawn }) => {
	const p = spawn(process.execPath, [jalanMjs, '--putaran', '08:30', '--tanpa-pindah'], { env: { ...env, LANTAI: lantai } }); let o = '';
	p.stdout.on('data', (d) => (o += d)); p.stderr.on('data', (d) => (o += d)); p.on('close', (kode) => res({ kode, o }));
}));
r = await jalankanJalan('');
cek('jalan.mjs tanpa LANTAI: kode 2 dan pesan', r.kode === 2 && /LANTAI di lantai.env belum diisi/.test(r.o), r.o);
r = await jalankanJalan('2');
const log = readFileSync(join(dir, 'hasil', 'jalan.log'), 'utf8');
cek('jalan.mjs lantai 2: slot 08:35, tes jalan, tercatat di jalan.log', /Lantai 2, putaran 08:30, slot 08:35 sampai 08:40/.test(log) && /percobaan 1/.test(log) && [0, 12].includes(r.kode), r.o);

relay.close();
rmSync(dir, { recursive: true, force: true });
console.log(`\n${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
