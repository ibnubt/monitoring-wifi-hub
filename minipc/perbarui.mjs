// Pembaruan program saat slot tes, satu-satunya waktu mini PC punya internet. Dipanggil tes.mjs sebelum WiFi diputus.
// Mini PC mengikuti cabang `rilis`, bukan `main`. Lantai 1 langsung memakai versi baru. Lantai lain memasangnya
// paling cepat 20 jam setelah pertama kali melihat versi itu (praktisnya sore berikutnya), supaya versi yang
// bermasalah ketahuan di lantai 1 dulu. Dihitung dari saat terlihat, bukan tanggal commit, karena commit lama bisa
// dinaikkan ke rilis belakangan.
// Setelah diperbarui, program diperiksa (node --check dan --periksa). Kalau gagal, kembali ke versi sebelumnya.
import { execFile } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
// Git tidak boleh menunggu jawaban (misalnya meminta login), karena berjalan tanpa layar.
const ENV = { ...process.env, GIT_TERMINAL_PROMPT: '0' };
const pendek = (h) => h.slice(0, 7);

export async function versi(akar) {
	try { return (await run('git', ['-C', akar, 'rev-parse', '--short', 'HEAD'], { env: ENV, timeout: 10_000, windowsHide: true })).stdout.trim(); } catch { return null; }
}

export async function perbarui({ akar, lantai, data = join(akar, 'minipc'), cabang = 'rilis', jedaMs = 20 * 3_600_000, sekarang = Date.now() }) {
	const git = async (...a) => (await run('git', ['-C', akar, ...a], { env: ENV, timeout: 60_000, windowsHide: true })).stdout.trim();
	try { await git('rev-parse', '--git-dir'); }
	catch { return { lewat: true, ket: 'Tidak bisa memperbarui: folder program tidak diambil dengan git clone, atau Git belum terpasang' }; }
	const lama = await git('rev-parse', 'HEAD');
	await git('fetch', '-q', 'origin', `+refs/heads/${cabang}:refs/remotes/origin/${cabang}`);
	const baru = await git('rev-parse', `origin/${cabang}`);
	if (baru === lama) return { lewat: true, ket: `Sudah versi terbaru (${pendek(lama)})` };
	const catatan = join(data, 'hasil', 'perbarui.json');
	let c = {}; try { c = JSON.parse(readFileSync(catatan, 'utf8')); } catch {}
	if (c.versi !== baru) { c = { versi: baru, dilihat: sekarang }; mkdirSync(join(data, 'hasil'), { recursive: true }); writeFileSync(catatan, JSON.stringify(c)); }
	if (lantai !== 1 && sekarang - c.dilihat < jedaMs) return { lewat: true, ket: `Versi ${pendek(baru)} dicoba di lantai 1 dulu, dipasang di lantai ini mulai besok` };
	await git('checkout', '-q', '-f', '-B', cabang, baru);
	const rusak = await periksa(join(akar, 'minipc'));
	if (rusak) {
		await git('checkout', '-q', '-f', '-B', cabang, lama);
		throw new Error(`Versi ${pendek(baru)} tidak lolos pemeriksaan (${rusak}). Kembali ke ${pendek(lama)}.`);
	}
	return { ket: `Diperbarui dari ${pendek(lama)} ke ${pendek(baru)}, dipakai mulai slot berikutnya` };
}

async function periksa(dir) {
	for (const f of readdirSync(dir).filter((f) => f.endsWith('.mjs'))) {
		try { await run(process.execPath, ['--check', join(dir, f)], { timeout: 30_000, windowsHide: true }); }
		catch (e) { return `${f}: ${String(e.stderr || e.message).trim().split('\n').find((s) => /Error/.test(s)) ?? 'sintaks salah'}`; }
	}
	for (const f of ['tes.mjs', 'jalan.mjs']) {
		try { await run(process.execPath, [join(dir, f), '--periksa'], { timeout: 30_000, windowsHide: true }); }
		catch (e) { return `${f} tidak bisa dijalankan: ${String(e.stderr || e.message).trim().split('\n').pop()}`; }
	}
	return null;
}
