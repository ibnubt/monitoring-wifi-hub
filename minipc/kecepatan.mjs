// Tes kecepatan bawaan, tanpa program tambahan dan tanpa lisensi yang harus disetujui.
// Mengukur ke speed.cloudflare.com, server yang sama dengan halaman tes kecepatan Cloudflare.
// Ping: median 10 permintaan kecil. Unduh dan unggah: beberapa sambungan sekaligus, detik pertama tidak dihitung.
const DASAR = 'https://speed.cloudflare.com';
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

export async function tesKecepatan({ detikUnduh = 10, detikUnggah = 8, alurUnduh = 6, alurUnggah = 4 } = {}) {
	let lokasi = null;
	// Ping: RTT TCP yang diukur server Cloudflare (header server-timing, cfL4 rtt dalam mikrodetik).
	// Kalau tidak ada, waktu permintaan dikurangi lama proses di server. Dua permintaan pertama untuk membuka sambungan.
	const t = [];
	let galat = null;
	for (let i = 0; i < 12; i++) {
		try {
			const t0 = performance.now();
			const r = await fetch(`${DASAR}/__down?bytes=0`, { signal: AbortSignal.timeout(10_000) });
			await r.arrayBuffer();
			const st = r.headers.get('server-timing') ?? '';
			const rtt = /[?&]rtt=(\d+)/.exec(st)?.[1], proses = [...st.matchAll(/dur=([\d.]+)/g)].reduce((a, m) => a + Number(m[1]), 0);
			lokasi ??= r.headers.get('cf-ray')?.split('-')[1] ?? null;
			if (i >= 2) t.push(rtt ? Number(rtt) / 1000 : Math.max(0, performance.now() - t0 - proses));
		} catch (e) { galat = e; }
	}
	if (t.length < 5) throw new Error(`server tes kecepatan tidak menjawab (${galat?.cause?.code || galat?.message})`);
	const ping = median(t);
	// Kalau unduh atau unggah gagal, angka yang sudah terukur ikut dibawa di galat (err.sebagian) supaya tetap dilaporkan.
	const sebagian = (e, x) => Object.assign(e, { sebagian: { ping, ...x } });
	const unduh = await ulangSekali('unduh', () => ukur(detikUnduh, alurUnduh, async (sinyal, tambah) => {
		// Server menolak permintaan lebih dari 25 MB (403), jadi tiap alur mengulang unduhan 25 MB.
		const r = await fetch(`${DASAR}/__down?bytes=25000000`, { signal: sinyal });
		if (!r.ok) throw new Error(`server menjawab ${r.status}`);
		for await (const c of r.body) tambah(c.length);
	})).catch((e) => { throw sebagian(e, {}); });
	const isi = crypto.getRandomValues(new Uint8Array(65_536)), potong = new Uint8Array(1_000_000);
	for (let i = 0; i < potong.length; i += isi.length) potong.set(isi.subarray(0, Math.min(isi.length, potong.length - i)), i);
	const unggah = await ulangSekali('unggah', () => ukur(detikUnggah, alurUnggah, async (sinyal, tambah) => {
		const r = await fetch(`${DASAR}/__up`, { method: 'POST', body: potong, signal: sinyal, headers: { 'content-type': 'application/octet-stream' } });
		await r.arrayBuffer();
		if (!r.ok) throw new Error(`server menjawab ${r.status}`);
		tambah(potong.length);
	})).catch((e) => { throw sebagian(e, { unduh }); });
	return { ping, unduh, unggah, server: `speed.cloudflare.com${lokasi ? ` (${lokasi})` : ''}` };
}

/** Sambungan yang baru terbentuk kadang belum mengalirkan data. Kalau begitu, tunggu 3 detik lalu ulang sekali. */
async function ulangSekali(nama, fn) {
	try { return await fn(); }
	catch (e1) {
		await tidur(3000);
		try { return await fn(); } catch (e2) { throw new Error(`${nama}: ${e2.message} (percobaan pertama: ${e1.message})`); }
	}
}

/** Menjalankan beberapa alur sekaligus selama `detik`, menghitung byte setelah detik pertama. Hasil dalam Mbps. */
async function ukur(detik, alur, satuPutaran) {
	const ctrl = new AbortController();
	let byte = 0, hitung = false, galat = null;
	const tambah = (n) => { if (hitung) byte += n; };
	const kerja = Array.from({ length: alur }, async () => {
		while (!ctrl.signal.aborted) {
			try { await satuPutaran(ctrl.signal, tambah); }
			catch (e) { if (!ctrl.signal.aborted) { galat = e; await tidur(500); } }
		}
	});
	await tidur(1000);
	hitung = true;
	const t1 = performance.now();
	await tidur((detik - 1) * 1000);
	const b = byte, dt = (performance.now() - t1) / 1000;
	ctrl.abort();
	await Promise.all(kerja);
	if (!b) throw new Error(`tidak ada data yang mengalir${galat ? ` (${galat.cause?.code || galat.message})` : ''}`);
	return (b * 8) / dt / 1e6;
}
