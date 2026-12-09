import { N_LANTAI, geser, jamWIB, validTgl } from '#lib/jadwal.js';
import { PRODUKSI } from '#lib/server/db.js';
import { need } from '#lib/server/guard.js';
import { ambil, hariIni } from '#lib/server/repo.js';
import { LABEL } from '#lib/status.js';
import type { RequestEvent } from './$types.js';
// Pemisah titik koma dan desimal koma, supaya langsung rapi di Excel berbahasa Indonesia.
const sel = (v: unknown) => (v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : /[;"\n\r]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v));
export function GET({ url, locals }: RequestEvent) {
	need(locals);
	const q = (k: string) => url.searchParams.get(k), hari = hariIni(), l = Number(q('lantai')), lantai = Number.isInteger(l) && l >= 1 && l <= N_LANTAI ? l : 0;
	const sampai = validTgl(q('sampai')) && q('sampai')! <= hari ? q('sampai')! : hari, min = geser(sampai, -184), d = validTgl(q('dari')) && q('dari')! <= sampai ? q('dari')! : geser(sampai, -29), dari = d < min ? min : d;
	const baris: unknown[][] = [['Tanggal', 'Putaran', 'Lantai', 'Status', 'Unduh (Mbps)', 'Unggah (Mbps)', 'Sinyal WiFi', 'Sinyal (dBm)', 'Ping (ms)', 'Percobaan', 'Waktu tes', 'Keterangan'],
		...ambil(dari, sampai).filter((c) => !lantai || c.lantai === lantai).map((c) => [c.tanggal, c.putaran, c.lantai, LABEL[c.state], c.h?.unduh, c.h?.unggah, c.h?.sinyal == null ? '' : c.lemah ? 'Lemah' : 'Kuat', c.h?.sinyal, c.h?.ping, c.h?.percobaan, c.h ? jamWIB(c.h.waktu) : '', c.alasan])];
	return new Response('﻿' + baris.map((b) => b.map(sel).join(';')).join('\r\n') + '\r\n', { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="${PRODUKSI ? '' : 'DATA CONTOH - '}WiFi ${lantai ? `lantai ${lantai} ` : ''}${dari} sd ${sampai}.csv"` } });
}
