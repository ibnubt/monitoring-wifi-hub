// Pemeriksaan dan penyimpanan satu laporan mini PC. Dipakai bersama oleh /api/hasil (kirim langsung ke Hub)
// dan relay.ts (diambil dari perantara), supaya aturannya persis sama.
import { isIP } from 'node:net';
import { HARI, LANGKAH, PUTARAN, SLOT, slotMs, tglWIB, validTgl } from '#lib/jadwal.js';
import type { Hasil } from '#lib/types.js';
import { catatIpLan, catatKiriman, terima } from './repo.js';

export type Lolos = { ok: true; h: Hasil; ip_lan: string | null };
export type Periksa = Lolos | { ok: false; kode: number; pesan: string };

/** diterima = jam laporan sampai di Hub atau di perantara. Jam ini yang menentukan tepat waktu atau susulan. */
export function periksaLaporan(d: unknown, lantai: number, diterima: number): Periksa {
	const salah = (kode: number, pesan: string): Periksa => ({ ok: false, kode, pesan });
	if (!d || typeof d !== 'object' || Array.isArray(d)) return salah(400, 'Format JSON tidak valid');
	const o = d as Record<string, unknown>, tanggal = String(o.tanggal ?? ''), putaran = String(o.putaran ?? '');
	if (!validTgl(tanggal) || !PUTARAN.includes(putaran as never)) return salah(422, 'tanggal (YYYY-MM-DD) atau putaran (08:30, 12:00, 15:30) tidak sesuai');
	const slot = slotMs(tanggal, putaran, lantai);
	if (slot > diterima + SLOT || diterima - slot > 7 * HARI) return salah(422, 'Jadwal di luar rentang yang diterima (7 hari terakhir)');
	const langkah = (k: string) => { const v = o[k] == null ? null : String(o[k]); if (v && !LANGKAH.includes(v as never)) throw `${k} harus salah satu dari: ${LANGKAH.join(', ')}`; return v; };
	const angka = (k: string, lo: number, hi: number) => { const v = o[k]; if (v == null) return null; if (typeof v !== 'number' || !(v >= lo && v <= hi)) throw `Nilai ${k} di luar rentang`; return v; };
	try {
		if (o.sinyal_dbm === 0) throw 'sinyal_dbm 0 berarti sinyal tidak terbaca. Baca ulang sinyal sebelum mengirim.';
		const gagal_di = langkah('gagal_di'), awal = langkah('percobaan_awal_gagal_di'), percobaan = angka('percobaan', 1, 2) ?? 1;
		if (!Number.isInteger(percobaan)) throw 'percobaan harus 1 atau 2';
		const n = { sinyal: angka('sinyal_dbm', -120, -1), ping: angka('ping_ms', 0, 60000), unduh: angka('unduh_mbps', 0, 100000), unggah: angka('unggah_mbps', 0, 100000) };
		if (!gagal_di && Object.values(n).some((v) => v === null)) throw 'sinyal_dbm, ping_ms, unduh_mbps, dan unggah_mbps wajib diisi, kecuali gagal_di diisi';
		const w = typeof o.waktu === 'string' ? Date.parse(o.waktu) : NaN, waktu = Number.isFinite(w) && tglWIB(w) === tanggal ? w : slot;
		// IP LAN mini PC (opsional), supaya teknisi tahu alamat untuk SSH. Nilai yang bukan alamat IP diabaikan.
		const ip_lan = typeof o.ip_lan === 'string' && o.ip_lan.length <= 45 && isIP(o.ip_lan) ? o.ip_lan : null;
		return { ok: true, h: { ...n, tanggal, putaran, lantai, percobaan, awal, waktu, diterima, gagal_di }, ip_lan };
	} catch (e) { if (typeof e === 'string') return salah(422, e); throw e; }
}

/** Simpan laporan yang lolos, catat IP LAN dan catatan kiriman. diam = jangan kabari browser per laporan (dipakai saat mengambil banyak sekaligus). */
export function simpanLaporan(p: Lolos, ip: string, diam = false) {
	const status = terima(p.h, diam);
	if (p.ip_lan) catatIpLan(p.h.lantai, p.ip_lan);
	catatKiriman(p.h.lantai, ip, 200, `${p.h.tanggal} ${p.h.putaran}: ${status}`);
	return status;
}
