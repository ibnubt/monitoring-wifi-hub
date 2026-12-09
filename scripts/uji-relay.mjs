// Uji perantara: menjalankan relay/Code.gs asli di Node dengan tiruan layanan Google (Sheet, Properties, Lock, Utilities),
// di belakang server tiruan yang menjawab lewat redirect seperti Apps Script. Lalu Hub mode sungguhan mengambil dari situ.
// Tidak menyentuh data/ milik Hub yang sedang jalan. Perlu `npm run build` dulu.
//   node scripts/uji-relay.mjs        (port 5195 untuk perantara tiruan, 5197 untuk Hub uji)
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import vm from 'node:vm';

const AKAR = fileURLToPath(new URL('..', import.meta.url)), KODE = readFileSync(join(AKAR, 'relay', 'Code.gs'), 'utf8');
const P_RELAY = 5195, P_HUB = 5197, HUB = `http://127.0.0.1:${P_HUB}`, RELAY = `http://127.0.0.1:${P_RELAY}/exec`;
const SANDI = 'uji-sandi-12345', KUNCI = 'kunci-hub-uji-0123456789abcdef';
const dir = mkdtempSync(join(tmpdir(), 'wifi-relay-uji-'));
let lulus = 0, gagal = 0;
const cek = (nama, ok, info = '') => { ok ? lulus++ : gagal++; console.log(`${ok ? 'OK   ' : 'GAGAL'} ${nama}${ok || info === '' ? '' : `  ->  ${info}`}`); };
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (s) => createHash('sha256').update(s, 'utf8').digest('hex');

/** Code.gs asli dengan tiruan layanan Google. jam() bisa diganti untuk menguji penghapusan baris lama. */
function buatPerantara() {
	const props = new Map(), lembar = new Map(), waktu = { geser: 0 };
	const buatLembar = () => {
		const rows = [];
		return { rows, appendRow: (a) => rows.push([...a]), getLastRow: () => rows.length, setFrozenRows() {},
			getRange: (r, c, nr, nc) => ({ getValues: () => rows.slice(r - 1, r - 1 + nr).map((x) => x.slice(c - 1, c - 1 + nc)) }),
			deleteRows: (mulai, n) => rows.splice(mulai - 1, n) };
	};
	const ctx = vm.createContext({
		SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: (n) => lembar.get(n) ?? null, insertSheet: (n) => { const s = buatLembar(); lembar.set(n, s); return s; } }) },
		PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (props.has(k) ? props.get(k) : null), setProperty: (k, v) => props.set(k, String(v)) }) },
		LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() {}, releaseLock() {} }) },
		// Apps Script mengembalikan byte bertanda (-128..127), jadi tiruannya juga begitu.
		Utilities: { DigestAlgorithm: { SHA_256: 'SHA_256' }, Charset: { UTF_8: 'UTF_8' }, computeDigest: (_a, s) => Array.from(new Int8Array(createHash('sha256').update(s, 'utf8').digest())) },
		ContentService: { MimeType: { JSON: 'JSON' }, createTextOutput: (isi) => ({ isi, setMimeType() { return this; } }) },
		Date: { now: () => Date.now() + waktu.geser }
	});
	vm.runInContext(KODE, ctx);
	return { props, waktu, lembar: () => lembar.get('laporan'),
		post: (isi) => JSON.parse(ctx.doPost({ postData: { contents: isi } }).isi),
		get: (q) => JSON.parse(ctx.doGet({ parameter: q }).isi) };
}

// ── 1. Code.gs sendiri ──────────────────────────────────────────────────────
{
	const p = buatPerantara(), tok = 'token-uji-abcdefghijklmnopqrstuvwxyz';
	cek('Perantara menolak laporan kosong', p.post('').ok === false);
	cek('Perantara menolak laporan lebih dari 8 KB', p.post(`{"a":"${'x'.repeat(9000)}"}`).ok === false);
	cek('Perantara menolak laporan tanpa token', /Token/.test(p.post('{"tanggal":"2026-12-01"}').pesan));
	const j = p.post(JSON.stringify({ tanggal: '2026-12-01', token: tok }));
	cek('Perantara menerima laporan bertoken, nomor 1', j.ok === true && j.id === 1, JSON.stringify(j));
	const b = p.lembar().rows[1];
	cek('Yang disimpan hash SHA-256 token, sama dengan hash di Hub', b[2] === `h${sha(tok)}`, b[2]);
	cek('Token asli tidak ikut tersimpan', !JSON.parse(b[3]).token && !JSON.stringify(p.lembar().rows).includes(tok));
	cek('Tanpa KUNCI_HUB, pengambilan ditolak', /belum diatur/.test(p.get({ kunci: '' }).pesan));
	p.props.set('KUNCI_HUB', KUNCI);
	cek('Kunci Hub salah ditolak', p.get({ kunci: 'salah', setelah: '0' }).ok === false);
	const a = p.get({ kunci: KUNCI, setelah: '0' });
	cek('Hub mengambil laporan baru dengan jam terima', a.ok && a.baris.length === 1 && a.baris[0].id === 1 && Number.isFinite(a.baris[0].waktu));
	for (let i = 0; i < 600; i++) p.post(JSON.stringify({ i, token: tok }));
	const h1 = p.get({ kunci: KUNCI, setelah: '0' }), h2 = p.get({ kunci: KUNCI, setelah: '500' });
	cek('Pengambilan per halaman 500 baris', h1.baris.length === 500 && h1.lagi === true && h2.baris.length === 101 && h2.lagi === false, `${h1.baris.length}/${h1.lagi}, ${h2.baris.length}/${h2.lagi}`);
	p.waktu.geser = 9 * 86400000;
	p.get({ kunci: KUNCI, setelah: '300' });
	cek('Baris yang sudah diambil dan lebih tua dari 8 hari dihapus, sisanya tetap', p.lembar().rows.length === 1 + 301 && p.lembar().rows[1][0] === 301, `${p.lembar().rows.length - 1} baris, pertama ${p.lembar().rows[1]?.[0]}`);
}

// ── 2. Hub mengambil dari perantara tiruan ─────────────────────────────────
const per = buatPerantara(); per.props.set('KUNCI_HUB', KUNCI);
const jawaban = new Map(); let nomor = 0, mati = false;
const srv = createServer(async (req, res) => {
	if (mati) { res.writeHead(503, { 'content-type': 'text/html' }); return res.end('<html>Service Unavailable</html>'); }
	const u = new URL(req.url, 'http://x');
	if (u.pathname === '/exec') {
		let isi = ''; for await (const c of req) isi += c;
		const out = req.method === 'POST' ? JSON.stringify(per.post(isi)) : JSON.stringify(per.get(Object.fromEntries(u.searchParams)));
		const k = String(++nomor); jawaban.set(k, out);
		res.writeHead(302, { location: `/echo?k=${k}` }); return res.end(); // Apps Script selalu menjawab lewat redirect
	}
	if (u.pathname === '/echo') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(jawaban.get(u.searchParams.get('k')) ?? '{}'); }
	res.writeHead(404); res.end();
});
await new Promise((r) => srv.listen(P_RELAY, '127.0.0.1', r));

function nyalakan(denganSandi) {
	const env = { ...process.env, MODE: 'produksi', PORT: String(P_HUB), HOST: '127.0.0.1', ORIGIN: HUB, DATA_DIR: dir, RELAY_URL: RELAY, RELAY_KUNCI: KUNCI, RELAY_JEDA: '1' };
	if (denganSandi) env.ADMIN_PASSWORD = SANDI; else delete env.ADMIN_PASSWORD;
	const p = spawn(process.execPath, ['scripts/hub.mjs'], { cwd: AKAR, env, stdio: ['ignore', 'pipe', 'pipe'] });
	p.log = ''; p.stdout.on('data', (d) => (p.log += d)); p.stderr.on('data', (d) => (p.log += d));
	p.selesai = new Promise((r) => p.on('exit', (code) => r({ code })));
	return p;
}
async function siap(p) { for (let i = 0; i < 100; i++) { try { await fetch(HUB); return true; } catch { if (p.exitCode !== null) break; await tidur(150); } } console.log(p.log); return false; }
async function matikan(p) {
	const t = Date.now(); p.kill(process.platform === 'win32' ? undefined : 'SIGTERM');
	const r = await Promise.race([p.selesai, tidur(5000).then(() => null)]); if (!r) p.kill('SIGKILL');
	return { r, ms: Date.now() - t };
}
const form = (path, data, sid) => fetch(`${HUB}${path}`, { method: 'POST', redirect: 'manual', body: new URLSearchParams(data),
	headers: { origin: HUB, 'content-type': 'application/x-www-form-urlencoded', 'x-sveltekit-action': 'true', ...(sid ? { cookie: `sid=${sid}` } : {}) } });
const masuk = async () => /sid=([^;]+)/.exec((await form('/login', { username: 'ga', password: SANDI })).headers.get('set-cookie') ?? '')?.[1];
/** Seperti mini PC: POST ke perantara, ikuti redirect, baca JSON. */
const kirim = async (isi) => (await fetch(RELAY, { method: 'POST', body: JSON.stringify(isi) })).json();
const baca = (sql, ...a) => { const db = new DatabaseSync(join(dir, 'hub.db'), { readOnly: true }); try { return db.prepare(sql).all(...a); } finally { db.close(); } };
async function tunggu(f, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { try { if (f()) return true; } catch { /* database belum ada */ } await tidur(200); } return false; }
const pengaturan = async (sid) => (await fetch(`${HUB}/pengaturan`, { headers: { cookie: `sid=${sid}` } })).text();

let hub = nyalakan(true);
try {
	cek('Hub menyala dengan perantara diatur', await siap(hub));
	let sid = await masuk();
	const t = await (await form('/pengaturan?/token', { no: '1' }, sid)).json(), isi = JSON.parse(t.data), token = isi[isi[0].token];
	cek('Token lantai 1 dibuat', typeof token === 'string' && token.length > 20);
	const kemarin = new Date(Date.now() + 7 * 3600e3 - 86400e3).toISOString().slice(0, 10);
	const lap = { tanggal: kemarin, putaran: '08:30', percobaan: 1, sinyal_dbm: -55, ping_ms: 12, unduh_mbps: 80, unggah_mbps: 40, ip_lan: '10.20.30.15' };

	const j = await kirim({ ...lap, token });
	cek('Mini PC mengirim ke perantara, diterima', j.ok === true, JSON.stringify(j));
	cek('Hub mengambil laporan dari perantara', await tunggu(() => baca("select 1 from hasil where putaran = '08:30'").length === 1));
	const jamPerantara = per.lembar().rows.find((r) => r[0] === j.id)[1], h = baca("select diterima from hasil where putaran = '08:30'")[0];
	cek('Jam terima di Hub = jam terima di perantara', h?.diterima === jamPerantara, `${h?.diterima} vs ${jamPerantara}`);

	await kirim({ ...lap, token: 'token-salah-abcdefghijklmnop' });
	await kirim({ ...lap, putaran: '12:00', sinyal_dbm: 0, token });
	cek('Token salah lewat perantara tercatat 401', await tunggu(() => baca("select 1 from kiriman where kode = 401 and ip = 'perantara' and lantai is null").length === 1));
	cek('Laporan tidak sah lewat perantara tercatat 422', await tunggu(() => baca("select 1 from kiriman where kode = 422 and ip = 'perantara' and lantai = 1").length === 1));
	let html = await pengaturan(sid);
	cek('Pengaturan: status pengambilan dari perantara', /Diambil dari perantara tiap 1 detik/.test(html));
	cek('Pengaturan: IP LAN dari laporan lewat perantara', html.includes('10.20.30.15'));

	// Tunggu sampai status berubah, bukan jeda tetap: fetch Node kadang tertahan sekitar 2 detik saat memakai ulang sambungan ke server lokal.
	const tungguStatus = async (re) => { const t = Date.now(); let x = ''; while (Date.now() - t < 10000) { x = await pengaturan(sid); if (re.test(x)) break; await tidur(300); } return x; };
	mati = true; html = await tungguStatus(/Belum bisa mengambil dari perantara sejak/);
	cek('Perantara tidak bisa dihubungi: Pengaturan menunjukkan sejak kapan dan sebabnya', /Belum bisa mengambil dari perantara sejak/.test(html) && /kode 503/.test(html));
	mati = false; html = await tungguStatus(/Diambil dari perantara/);
	const statusTeks = (x) => (/Pengambilan laporan<\/div><div class="card-sub">(.*?)<\/div>/s.exec(x)?.[1] ?? '').replace(/<[^>]+>/g, '');
	cek('Perantara hidup lagi: pengambilan pulih sendiri', /Diambil dari perantara/.test(html) && !/Belum bisa mengambil/.test(html), statusTeks(html));

	const m = await matikan(hub);
	if (process.platform !== 'win32') cek('Hub berhenti bersih dengan SIGTERM walau pengambilan berjalan', m.r?.code === 0 && m.ms < 3000, `${JSON.stringify(m.r)} dalam ${m.ms} ms`);
	// Selama Hub mati: laporan menunggu di perantara. Jam terimanya dibuat terlambat 3 jam untuk menguji susulan.
	const j2 = await kirim({ ...lap, putaran: '15:30', token });
	const telat = Date.parse(`${kemarin}T15:30:00+07:00`) + 3 * 3600e3;
	per.lembar().rows.find((r) => r[0] === j2.id)[1] = telat;
	hub = nyalakan(false);
	cek('Hub menyala lagi tanpa ADMIN_PASSWORD', await siap(hub));
	cek('Laporan yang menunggu selama Hub mati ikut terambil', await tunggu(() => baca("select 1 from hasil where putaran = '15:30'").length === 1));
	cek('Jam terima laporan itu tetap jam perantara (dinilai susulan)', baca("select diterima from hasil where putaran = '15:30'")[0]?.diterima === telat);
	cek('Laporan yang sudah diambil tidak diproses ulang', baca("select count(*) n from kiriman where pesan like '% 08:30: %'")[0].n === 1);
	cek('Nomor terakhir tersimpan di database', Number(baca("select v from setting where k = 'relay_setelah'")[0]?.v) === j2.id);
} catch (e) {
	cek('Uji berjalan tanpa error', false, e.stack); console.log(hub.log);
} finally {
	await matikan(hub); srv.close();
	rmSync(dir, { recursive: true, force: true });
	cek('Database uji dihapus', !existsSync(dir));
	console.log(`\n${lulus} lulus, ${gagal} gagal`);
	process.exit(gagal ? 1 : 0);
}
