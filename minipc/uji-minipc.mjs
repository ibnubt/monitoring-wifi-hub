// Uji program mini PC tanpa memindah WiFi: membaca contoh keluaran netsh Windows, lalu menjalankan tes.mjs --tanpa-pindah
// dengan speedtest tiruan dan perantara tiruan (berhasil, gagal masuk antrean, lalu antrean terkirim).
// Juga: hitungan password bulanan (sandi.mjs) dan pembaruan program dari cabang rilis (perbarui.mjs, dengan repo git sementara).
// Hasil dan antrean ditulis ke folder sementara, folder minipc tidak tersentuh. Jalan di macOS.
//   node minipc/uji-minipc.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bacaInterfaces } from './wifi-windows.mjs';
import { berikut, bulan, cekProfil, giliran, label, tebakan } from './sandi.mjs';
import { perbarui, versi } from './perbarui.mjs';

let lulus = 0, gagal = 0;
const cek = (nama, ok, info = '') => { ok ? lulus++ : gagal++; console.log(`${ok ? 'OK   ' : 'GAGAL'} ${nama}${ok ? '' : `  ->  ${info}`}`); };

// ---- netsh Windows
const win11 = `
There is 1 interface on the system:

    Name                   : Wi-Fi
    Description            : Intel(R) Wi-Fi 6E AX211 160MHz
    GUID                   : 0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d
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
cek('netsh Windows 11: SSID, BSSID, Rssi, Enterprise, GUID', i.ssid === 'PLN Net' && i.bssid === '3c:a8:2a:11:22:33' && i.sinyal_dbm === -58 && i.enterprise && i.nama === 'Wi-Fi' && i.guid === '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', JSON.stringify(i));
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

// ---- password bulanan: hitungan bulan dan tebakan
const wib = (s) => Date.parse(s + '+07:00');
cek('bulan WIB: 31 Des 23:59 masih Desember, 1 Jan 00:01 sudah Januari', bulan(wib('2026-12-31T23:59:00')) === '2026-12' && bulan(wib('2027-01-01T00:01:00')) === '2027-01');
cek('bulan berikut dan label melewati pergantian tahun', berikut('2026-12') === '2027-01' && label('2027-01') === 'Jan 2027' && bulan(wib('2026-12-30T10:00:00'), 1) === '2027-01');
cek('giliran putaran: lantai 1 pagi, 2 siang, 3 sore, 16 pagi', giliran(1) === '08:30' && giliran(2) === '12:00' && giliran(3) === '15:30' && giliran(16) === '08:30');
const t2jan = wib('2027-01-02T08:30:00');
cek('tebakan: aktif Des, 2 Jan, giliran lantai 1 = Jan 2027', tebakan({ aktif: '2026-12' }, t2jan, 1, '08:30').bulan === '2027-01');
cek('tebakan: bukan giliran putarannya, tidak menebak', !tebakan({ aktif: '2026-12' }, t2jan, 1, '12:00').bulan);
cek('tebakan: sudah menebak hari ini, tidak menebak lagi', !tebakan({ aktif: '2026-12', tebak: { bulan: '2027-01', tanggal: '2027-01-02' } }, t2jan, 1, '08:30').bulan);
cek('tebakan: hari berikutnya boleh menebak lagi', tebakan({ aktif: '2026-12', tebak: { bulan: '2027-01', tanggal: '2027-01-01' }, gagal: 1 }, t2jan, 1, '08:30').bulan === '2027-01');
cek('tebakan: bulan terlewat, bergantian Des lalu Jan', tebakan({ aktif: '2026-11' }, t2jan, 1, '08:30').bulan === '2026-12' && tebakan({ aktif: '2026-11', gagal: 1 }, t2jan, 1, '08:30').bulan === '2027-01');
cek('tebakan: password diganti lebih awal (29 Des) = Jan 2027', tebakan({ aktif: '2026-12' }, wib('2026-12-29T12:00:00'), 2, '12:00').bulan === '2027-01');
cek('tebakan: belum ada bulan aktif = bulan ini', tebakan({}, t2jan, 1, '08:30').bulan === '2027-01');
const peap = '<EAPConfig><EapHostConfig><EapMethod><Type xmlns="http://www.microsoft.com/provisioning/EapCommon">25</Type></EapMethod><Config><Eap xmlns="http://www.microsoft.com/provisioning/BaseEapConnectionPropertiesV1"><Type>25</Type><EapType><Eap><Type>26</Type></Eap></EapType></Eap></Config></EapHostConfig></EAPConfig>';
cek('profil PEAP-MSCHAPv2 dikenali, EAP-TLS ditolak', cekProfil(peap) && !cekProfil(peap.replace(/>25</g, '>13<').replace('<Type>26</Type>', '')));

// ---- pembaruan program dari cabang rilis, dengan repo git sementara
const g = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=uji', '-c', 'user.email=uji@contoh.invalid', '-c', 'init.defaultBranch=main', ...a], { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
const akarUji = mkdtempSync(join(tmpdir(), 'minipc-rilis-'));
const asal = join(akarUji, 'asal'), kerja = join(akarUji, 'kerja'), pc = join(akarUji, 'pc');
const baik = "if (process.argv.includes('--periksa')) { console.log('ok'); process.exit(0); }\n";
g(akarUji, 'init', '-q', '--bare', asal);
g(akarUji, 'clone', '-q', asal, kerja);
mkdirSync(join(kerja, 'minipc'));
const terbit = (isiTes, isiJalan = baik, tanggal) => {
	writeFileSync(join(kerja, 'minipc', 'tes.mjs'), isiTes); writeFileSync(join(kerja, 'minipc', 'jalan.mjs'), isiJalan); g(kerja, 'add', '-A');
	if (tanggal) process.env.GIT_COMMITTER_DATE = process.env.GIT_AUTHOR_DATE = tanggal;
	g(kerja, 'commit', '-q', '-m', 'versi');
	delete process.env.GIT_COMMITTER_DATE; delete process.env.GIT_AUTHOR_DATE; g(kerja, 'push', '-q', 'origin', 'HEAD:main', 'HEAD:rilis'); return g(kerja, 'rev-parse', 'HEAD'); };
const v1 = terbit(baik);
g(akarUji, 'clone', '-q', asal, pc);
writeFileSync(join(pc, 'minipc', 'lantai.env'), 'LANTAI=2\n');
// Commit lama (3 hari lalu) yang baru dinaikkan ke rilis tetap harus menunggu di lantai 2.
const v2 = terbit(baik + '// versi 2\n', baik, new Date(Date.now() - 3 * 86_400_000).toISOString());
const kini = () => g(pc, 'rev-parse', 'HEAD');
let p = await perbarui({ akar: pc, lantai: 2, data: join(akarUji, 'data') });
cek('lantai 2: versi baru terlihat (commit 3 hari lalu), belum dipasang', p.lewat && kini() === v1 && /lantai 1 dulu/.test(p.ket), JSON.stringify(p));
p = await perbarui({ akar: pc, lantai: 2, data: join(akarUji, 'data'), sekarang: Date.now() + 21 * 3_600_000 });
cek('lantai 2: 21 jam setelah terlihat dipasang, lantai.env tetap ada', !p.lewat && kini() === v2 && readFileSync(join(pc, 'minipc', 'lantai.env'), 'utf8') === 'LANTAI=2\n', JSON.stringify(p));
p = await perbarui({ akar: pc, lantai: 1, data: join(akarUji, 'data') });
cek('sudah versi terbaru: tidak berubah', p.lewat && /terbaru/.test(p.ket) && kini() === v2, JSON.stringify(p));
terbit('ini bukan javascript (');
p = await perbarui({ akar: pc, lantai: 1, data: join(akarUji, 'data') }).catch((e) => ({ galat: e.message }));
cek('versi rusak (sintaks): kembali ke versi sebelumnya', p.galat && /tidak lolos pemeriksaan/.test(p.galat) && kini() === v2, JSON.stringify(p));
terbit(baik, "throw new Error('rusak saat dimuat');\n");
p = await perbarui({ akar: pc, lantai: 1, data: join(akarUji, 'data') }).catch((e) => ({ galat: e.message }));
cek('versi rusak (gagal dimuat): kembali ke versi sebelumnya', p.galat && /jalan\.mjs/.test(p.galat) && kini() === v2, JSON.stringify(p));
const v5 = terbit(baik + '// versi 5\n');
p = await perbarui({ akar: pc, lantai: 1, data: join(akarUji, 'data') });
cek('lantai 1: versi baru langsung dipasang, versi pendek terbaca', kini() === v5 && (await versi(pc)) === v5.slice(0, 7), JSON.stringify(p));
rmSync(akarUji, { recursive: true, force: true });

const periksa = (f) => spawnSync(process.execPath, [fileURLToPath(new URL(f, import.meta.url)), '--periksa'], { encoding: 'utf8', env: { ...process.env, LANTAI: '' } });
cek('tes.mjs dan jalan.mjs --periksa: kode 0', [periksa('tes.mjs'), periksa('jalan.mjs')].every((r) => r.status === 0 && r.stdout.trim() === 'ok'));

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
cek('bentuk laporan sesuai Hub', l && /^\d{4}-\d\d-\d\d$/.test(l.tanggal) && l.putaran === '08:30' && l.percobaan === 1 && l.waktu.startsWith(l.tanggal + 'T') && l.waktu.endsWith('+07:00') && l.gagal_di === null && typeof l.ip_lan === 'string' && /^[0-9a-f]{7,}$/.test(l.versi), JSON.stringify(l));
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
