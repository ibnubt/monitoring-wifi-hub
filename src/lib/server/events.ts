// Kabar perubahan data ke semua browser yang terbuka (Server-Sent Events).
import type { Kabar } from '#lib/types.js';
const g = globalThis as unknown as { __wifiSubs?: Set<(k: Kabar) => void> };
const subs = (g.__wifiSubs ??= new Set());
export function subscribe(fn: (k: Kabar) => void) { subs.add(fn); return () => subs.delete(fn); }
/** Sambungan langsung yang sedang terbuka. Semua ditutup saat server dimatikan. */
export const aliran = ((globalThis as unknown as { __wifiAliran?: Set<() => void> }).__wifiAliran ??= new Set());
/** Naik setiap kali data berubah. Dipakai untuk membuang hasil hitungan lama. */
export const versi = { n: 0 };
export function broadcast(k: Kabar) {
	if (k.tipe === 'data') versi.n++; for (const f of subs) try { f(k); } catch { subs.delete(f); } }
