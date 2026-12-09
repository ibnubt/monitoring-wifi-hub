// Batas jumlah kiriman ke /api/hasil, disimpan di memori. Hilang saat Hub dinyalakan ulang, dan itu tidak masalah.
function pembatas(maks: number, jendela: number) {
	const m = new Map<string, number[]>();
	const ambil = (k: string) => { const n = Date.now(), a = (m.get(k) ?? []).filter((t) => n - t < jendela); if (a.length) m.set(k, a); else m.delete(k); return a; };
	return {
		penuh: (k: string) => ambil(k).length >= maks,
		catat(k: string) {
			const a = ambil(k); a.push(Date.now()); m.set(k, a.slice(-maks));
			if (m.size > 2000) for (const x of [...m.keys()]) ambil(x);
		}
	};
}
/** Token tidak dikenal: paling banyak 20 per 10 menit per IP. Hanya token salah yang dihitung, karena semua lantai keluar lewat IP kantor yang sama. */
export const tokenSalah = pembatas(20, 10 * 60_000);
/** Per lantai: paling banyak 60 kiriman per jam. Cukup untuk antrean 7 hari (21 laporan) yang dikirim sekaligus. */
export const perLantai = pembatas(60, 60 * 60_000);
/** IP pengirim. Kalau ADDRESS_HEADER diatur tetapi permintaan tidak lewat proxy (misalnya dibuka langsung di Hub), jangan error. */
export function alamat(f: () => string) { try { return f(); } catch { return 'tidak diketahui'; } }
