import { HARI, tglWIB } from './jadwal';
const TZ = 'Asia/Jakarta';
const F = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('id-ID', { timeZone: TZ, ...o });
const fJam = F({ hour: '2-digit', minute: '2-digit', hour12: false }), fTgl = F({ day: 'numeric', month: 'short' }), fPanjang = F({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const D = (x: string | number) => new Date(typeof x === 'string' && x.length === 10 ? `${x}T05:00:00+07:00` : x);
export const jam = (x?: number | null) => (x ? fJam.format(x).replace(':', '.').replace('.', ':') : '—');
export const tgl = (x: string | number) => fTgl.format(D(x));
export const tglPanjang = (x: string | number) => fPanjang.format(D(x));
export function waktu(ms?: number | null, now = Date.now()) {
	if (!ms) return '—';
	const t = tglWIB(ms);
	return t === tglWIB(now) ? jam(ms) : t === tglWIB(now - HARI) ? `Kemarin ${jam(ms)}` : `${tgl(ms)} ${jam(ms)}`;
}
export const angka = (n: number | null | undefined, d = 0) => (n === null || n === undefined || Number.isNaN(n) ? '—' : n.toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: d }));
