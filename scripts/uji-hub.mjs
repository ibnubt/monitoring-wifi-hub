// Uji Hub mode sungguhan. Menyalakan Hub kedua di port uji dengan database sementara, menguji kiriman mini PC,
// Pengaturan, catatan kiriman, batas kiriman, cadangan, berhenti dan nyala ulang, lalu menghapus database ujinya.
// Tidak menyentuh data/ milik Hub yang sedang jalan. Perlu `npm run build` dulu.
//   node scripts/uji-hub.mjs          (port uji 5197, ganti dengan PORT_UJI=...)
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const AKAR = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.env.PORT_UJI ?? 5197), URL_ = `http://127.0.0.1:${PORT}`, SANDI = 'uji-sandi-12345';
const dir = mkdtempSync(join(tmpdir(), 'wifi-hub-uji-'));
let lulus = 0, gagal = 0;
const cek = (nama, ok, info = '') => { ok ? lulus++ : gagal++; console.log(`${ok ? 'OK   ' : 'GAGAL'} ${nama}${ok || info === '' ? '' : `  ->  ${info}`}`); };

function nyalakan(denganSandi) {
	const env = { ...process.env, MODE: 'produksi', PORT: String(PORT), HOST: '127.0.0.1', ORIGIN: URL_, DATA_DIR: dir, ADDRESS_HEADER: 'CF-Connecting-IP' };
	if (denganSandi) env.ADMIN_PASSWORD = SANDI; else delete env.ADMIN_PASSWORD;
	const p = spawn(process.execPath, ['scripts/hub.mjs'], { cwd: AKAR, env, stdio: ['ignore', 'pipe', 'pipe'] });
	p.log = ''; p.stdout.on('data', (d) => (p.log += d)); p.stderr.on('data', (d) => (p.log += d));
	p.selesai = new Promise((r) => p.on('exit', (code, sig) => r({ code, sig })));
	return p;
}
async function tunggu(p) {
	for (let i = 0; i < 100; i++) { try { await fetch(URL_); return true; } catch { await new Promise((r) => setTimeout(r, 150)); } if (p.exitCode !== null) break; }
	console.log(p.log); return false;
}
async function matikan(p) {
	const t = Date.now(); p.kill(process.platform === 'win32' ? undefined : 'SIGTERM');
	const r = await Promise.race([p.selesai, new Promise((x) => setTimeout(() => x(null), 5000))]);
	if (!r) p.kill('SIGKILL');
	return { r, ms: Date.now() - t };
}

const IP_A = '203.0.113.7', IP_B = '198.51.100.9';
const kirim = (body, { token, ip = IP_A } = {}) => fetch(`${URL_}/api/hasil`, {
	method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body),
	headers: { 'content-type': 'application/json', ...(ip ? { 'cf-connecting-ip': ip } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }
});
const form = (path, data, sid) => fetch(`${URL_}${path}`, {
	method: 'POST', redirect: 'manual', body: new URLSearchParams(data),
	headers: { origin: URL_, 'content-type': 'application/x-www-form-urlencoded', 'cf-connecting-ip': IP_A, 'x-sveltekit-action': 'true', ...(sid ? { cookie: `sid=${sid}` } : {}) }
});
async function masuk() {
	const r = await form('/login', { username: 'ga', password: SANDI });
	return /sid=([^;]+)/.exec(r.headers.get('set-cookie') ?? '')?.[1];
}

let hub = nyalakan(true);
try {
	cek('Hub menyala dalam mode sungguhan', await tunggu(hub));
	let s = await fetch(`${URL_}/api/sehat`); cek('Cek hidup /api/sehat menjawab 200 tanpa login', s.status === 200 && (await s.json()).ok === true, s.status);
	const sid = await masuk();
	cek('Masuk dengan akun ga', !!sid);
	const t = await (await form('/pengaturan?/token', { no: '1' }, sid)).json(), isi = JSON.parse(t.data), token = isi[isi[0].token];
	cek('Token lantai 1 dibuat di Pengaturan', typeof token === 'string' && token.length > 20);

	const kemarin = new Date(Date.now() + 7 * 3600e3 - 86400e3).toISOString().slice(0, 10);
	const lap = { tanggal: kemarin, putaran: '08:30', percobaan: 1, waktu: `${kemarin}T08:31:00+07:00`, sinyal_dbm: -55, ping_ms: 12, unduh_mbps: 80, unggah_mbps: 40, ip_lan: '10.20.30.15' };
	let r = await kirim(lap); cek('Tanpa token ditolak 401', r.status === 401, r.status);
	r = await kirim(lap, { token: 'token-ngawur' }); cek('Token salah ditolak 401', r.status === 401, r.status);
	r = await kirim(lap, { token }); let j = await r.json(); cek('Laporan sah diterima', r.status === 200 && j.status === 'baru', `${r.status} ${JSON.stringify(j)}`);
	r = await kirim(lap, { token }); j = await r.json(); cek('Laporan yang sama tidak menimpa', j.status === 'ada', JSON.stringify(j));
	r = await kirim({ ...lap, putaran: '12:00', sinyal_dbm: 0 }, { token }); j = await r.json(); cek('Sinyal 0 dBm ditolak 422', r.status === 422 && /tidak terbaca/.test(j.pesan), `${r.status} ${j.pesan}`);
	r = await kirim({ ...lap, putaran: '15:30', ip_lan: 'bukan-ip' }, { token }); cek('IP LAN tidak sah diabaikan, laporan tetap masuk', r.status === 200, r.status);
	r = await kirim('{rusak', { token }); cek('JSON rusak ditolak 400', r.status === 400, r.status);
	r = await kirim(lap, { token, ip: null }); cek('Tanpa header Cloudflare tidak error', r.status === 200, r.status);

	const html = await (await fetch(`${URL_}/pengaturan`, { headers: { cookie: `sid=${sid}` } })).text();
	cek('Pengaturan menampilkan IP LAN 10.20.30.15', html.includes('10.20.30.15') && html.includes('IP LAN'));
	cek('Pengaturan menampilkan kiriman token tidak dikenal', /2 kiriman dengan token tidak dikenal/.test(html));
	cek('Pengaturan menampilkan kiriman ditolak per lantai', /2 kiriman ditolak, 24 jam/.test(html));

	// Batas token salah per IP: 20 per 10 menit. IP lain tidak terkena, token sah dari IP itu tetap diterima.
	const kode = [];
	for (let i = 0; i < 21; i++) kode.push((await kirim(lap, { token: `salah-${i}`, ip: IP_B })).status);
	cek('Token salah ke-21 dari satu IP dijawab 429', kode.slice(0, 20).every((k) => k === 401) && kode[20] === 429, kode.join(','));
	r = await kirim(lap, { token: 'salah-lagi', ip: IP_A }); cek('IP lain tetap dijawab 401, tidak ikut diblokir', r.status === 401, r.status);
	r = await kirim(lap, { token, ip: IP_B }); cek('Token sah dari IP yang dibatasi tetap diterima', r.status === 200, r.status);

	// Batas per lantai: 60 kiriman per jam. Sudah terpakai 7 kiriman bertoken sah di atas.
	let ke = 7, pertama429 = 0;
	while (ke < 70) { ke++; const s = (await kirim(lap, { token })).status; if (s === 429) { pertama429 = ke; break; } }
	cek('Kiriman ke-61 dari satu lantai dalam sejam dijawab 429', pertama429 === 61, `pertama 429 di kiriman ke-${pertama429}`);

	const db = new DatabaseSync(join(dir, 'hub.db'), { readOnly: true });
	const per = Object.fromEntries(db.prepare('select kode, count(*) n from kiriman group by kode').all().map((x) => [x.kode, x.n]));
	const ips = new Set(db.prepare('select distinct ip from kiriman').all().map((x) => x.ip));
	cek('Catatan kiriman berisi 200, 400, 401, 422, 429', [200, 400, 401, 422, 429].every((k) => per[k] > 0), JSON.stringify(per));
	cek('Token salah setelah batas tidak dicatat satu per satu', per[401] === 23, `401 tercatat ${per[401]} kali`);
	cek('IP pengirim tercatat dari header Cloudflare', ips.has(IP_A) && ips.has(IP_B) && ips.has('tidak diketahui'), [...ips].join(', '));
	cek('Lantai 1 menyimpan IP publik pengirim terakhir', db.prepare('select ip_kirim from lantai where no = 1').get().ip_kirim === IP_A); // kiriman sah terakhir: loop batas per lantai dari IP_A
	db.close();

	const cad = join(dir, 'cadangan');
	execFileSync(process.execPath, ['scripts/cadangkan.mjs', cad], { cwd: AKAR, env: { ...process.env, DATA_DIR: dir } });
	const f = readdirSync(cad).filter((x) => x.endsWith('.db'));
	const salin = f.length === 1 ? new DatabaseSync(join(cad, f[0]), { readOnly: true }) : null;
	cek('Cadangan dibuat saat Hub jalan, utuh, berisi 2 laporan', !!salin && salin.prepare('pragma integrity_check').get().integrity_check === 'ok' && salin.prepare('select count(*) n from hasil').get().n === 2, f.join(','));
	salin?.close();

	if (process.platform !== 'win32') { const m = await matikan(hub); cek('Hub berhenti bersih dengan SIGTERM', m.r && m.r.code === 0 && m.ms < 3000, `${JSON.stringify(m.r)} dalam ${m.ms} ms`); }
	else await matikan(hub);
	hub = nyalakan(false);
	cek('Nyala ulang tanpa ADMIN_PASSWORD memakai database yang sama', await tunggu(hub));
	cek('Masuk lagi setelah nyala ulang', !!(await masuk()));
} catch (e) {
	cek('Uji berjalan tanpa error', false, e.stack); console.log(hub.log);
} finally {
	await matikan(hub);
	rmSync(dir, { recursive: true, force: true });
	cek('Database uji dihapus', !existsSync(dir));
	console.log(`\n${lulus} lulus, ${gagal} gagal`);
	process.exit(gagal ? 1 : 0);
}
