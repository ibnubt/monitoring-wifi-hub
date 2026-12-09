// Receiver API: menerima hasil tes dari mini PC lantai lewat internet. Satu arah, Hub tidak pernah menghubungi mini PC.
// Setiap kiriman dicatat (tabel kiriman, 90 hari). Token salah dan kiriman berlebihan dibatasi (pembatas.ts).
import { json } from '@sveltejs/kit';
import { isIP } from 'node:net';
import { HARI, LANGKAH, PUTARAN, SLOT, slotMs, tglWIB, validTgl } from '#lib/jadwal.js';
import { alamat, perLantai, tokenSalah } from '#lib/server/pembatas.js';
import { catatIpLan, catatKiriman, lantaiDariToken, pantau, terima } from '#lib/server/repo.js';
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
	let d: Record<string, unknown>;
	try { d = JSON.parse(teks); if (!d || typeof d !== 'object') throw 0; } catch { return tolak(400, 'Format JSON tidak valid'); }
	const tanggal = String(d.tanggal ?? ''), putaran = String(d.putaran ?? '');
	if (!validTgl(tanggal) || !PUTARAN.includes(putaran as never)) return tolak(422, 'tanggal (YYYY-MM-DD) atau putaran (08:30, 12:00, 15:30) tidak sesuai');
	const now = Date.now(), slot = slotMs(tanggal, putaran, lantai);
	if (slot > now + SLOT || now - slot > 7 * HARI) return tolak(422, 'Jadwal di luar rentang yang diterima (7 hari terakhir)');
	const langkah = (k: string) => { const v = d[k] == null ? null : String(d[k]); if (v && !LANGKAH.includes(v as never)) throw `${k} harus salah satu dari: ${LANGKAH.join(', ')}`; return v; };
	const angka = (k: string, lo: number, hi: number) => { const v = d[k]; if (v == null) return null; if (typeof v !== 'number' || !(v >= lo && v <= hi)) throw `Nilai ${k} di luar rentang`; return v; };
	try {
		if (d.sinyal_dbm === 0) throw 'sinyal_dbm 0 berarti sinyal tidak terbaca. Baca ulang sinyal sebelum mengirim.';
		const gagal_di = langkah('gagal_di'), awal = langkah('percobaan_awal_gagal_di'), percobaan = angka('percobaan', 1, 2) ?? 1;
		if (!Number.isInteger(percobaan)) throw 'percobaan harus 1 atau 2';
		const n = { sinyal: angka('sinyal_dbm', -120, -1), ping: angka('ping_ms', 0, 60000), unduh: angka('unduh_mbps', 0, 100000), unggah: angka('unggah_mbps', 0, 100000) };
		if (!gagal_di && Object.values(n).some((v) => v === null)) throw 'sinyal_dbm, ping_ms, unduh_mbps, dan unggah_mbps wajib diisi, kecuali gagal_di diisi';
		const w = typeof d.waktu === 'string' ? Date.parse(d.waktu) : NaN, waktu = Number.isFinite(w) && tglWIB(w) === tanggal ? w : slot;
		const status = terima({ ...n, tanggal, putaran, lantai, percobaan, awal, waktu, diterima: now, gagal_di });
		// IP LAN mini PC (opsional), supaya teknisi tahu alamat untuk SSH. Nilai yang bukan alamat IP diabaikan.
		if (typeof d.ip_lan === 'string' && d.ip_lan.length <= 45 && isIP(d.ip_lan)) catatIpLan(lantai, d.ip_lan);
		catatKiriman(lantai, ip, 200, `${tanggal} ${putaran}: ${status}`); pantau();
		return json({ ok: true, status });
	} catch (e) { if (typeof e === 'string') return tolak(422, e); throw e; }
}
