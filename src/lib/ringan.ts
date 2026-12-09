// Pilihan gambar gedung: 3D hanya kalau komputer ini sanggup. Pilihan pemakai disimpan di browser ini saja.
export type Mode = '2d' | '3d';
const KUNCI = 'gedung-mode';
export const simpanMode = (m: Mode) => { try { localStorage.setItem(KUNCI, m); } catch { /* mode privat */ } };
export const modeTersimpan = (): Mode | null => { try { const m = localStorage.getItem(KUNCI); return m === '2d' || m === '3d' ? m : null; } catch { return null; } };
/** Nama kartu grafis, atau kosong kalau 3D akan digambar oleh CPU. */
let kartu: string | undefined;
export const kartuGrafis = (): string => (kartu ??= periksa()); // sekali saja: tiap pemeriksaan memakai satu jatah WebGL browser
function periksa(): string {
	try {
		const c = document.createElement('canvas'), g = c.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
		if (!g) return '';
		const e = g.getExtension('WEBGL_debug_renderer_info'), n = String(e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext();
		return /swiftshader|llvmpipe|software|basic render|softpipe|virgl|svga3d/i.test(n) ? '' : n || 'tidak diketahui';
	} catch { return ''; }
}
/** Cukup kuat untuk 3D tanpa diminta? Laptop kantor (4 thread, memori 4 GB, atau grafis bawaan Intel HD/UHD) langsung memakai versi ringan. */
export function kuat3D(kartu: string): boolean {
	const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
	return !!kartu && !/intel.*\b(u?hd)\b|mali|adreno|videocore/i.test(kartu) && (n.hardwareConcurrency ?? 8) > 4 && (n.deviceMemory ?? 8) > 4 && !n.connection?.saveData && !matchMedia('(prefers-reduced-motion: reduce)').matches && !matchMedia('(max-width: 1179px)').matches;
}
