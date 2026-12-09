// Receiver API: menerima hasil tes langsung dari mini PC lantai. Satu arah, Hub tidak pernah menghubungi mini PC.
// Dipakai kalau Hub bisa dijangkau dari internet. Kalau tidak, mini PC mengirim ke perantara dan Hub mengambilnya (relay.ts).
// Setiap kiriman dicatat (tabel kiriman, 90 hari). Token salah dan kiriman berlebihan dibatasi (pembatas.ts).
import { json } from '@sveltejs/kit';
import { periksaLaporan, simpanLaporan } from '#lib/server/laporan.js';
import { alamat, perLantai, tokenSalah } from '#lib/server/pembatas.js';
import { catatKiriman, lantaiDariToken, pantau } from '#lib/server/repo.js';
import type { RequestEvent } from './$types.js';

export async function POST({ request, getClientAddress }: RequestEvent) {
	const ip = alamat(getClientAddress);
	const token = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1], lantai = token ? lantaiDariToken(token) : undefined;
	const tolak = (status: number, pesan: string, headers?: Record<string, string>) => { catatKiriman(lantai ?? null, ip, status, pesan); return json({ ok: false, pesan }, { status, headers }); };
	if (!lantai) {
		// Token sah selalu diterima walau IP-nya sedang dibatasi: semua lantai keluar lewat IP kantor yang sama.
		if (tokenSalah.penuh(ip)) return json({ ok: false, pesan: 'Terlalu banyak token salah dari alamat ini. Coba lagi 10 menit lagi.' }, { status: 429, headers: { 'retry-after': '600' } });
		tokenSalah.catat(ip); return tolak(401, 'Token tidak dikenal');
	}
	if (perLantai.penuh(String(lantai))) return tolak(429, 'Terlalu banyak kiriman dari lantai ini dalam satu jam. Simpan di antrean dan kirim lagi nanti.', { 'retry-after': '600' });
	perLantai.catat(String(lantai));
	const teks = await request.text();
	if (teks.length > 8192) return tolak(413, 'Laporan terlalu besar');
	let d: unknown;
	try { d = JSON.parse(teks); } catch { return tolak(400, 'Format JSON tidak valid'); }
	const p = periksaLaporan(d, lantai, Date.now());
	if (!p.ok) return tolak(p.kode, p.pesan);
	const status = simpanLaporan(p, ip); pantau();
	return json({ ok: true, status });
}
