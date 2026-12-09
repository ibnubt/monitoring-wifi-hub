import { invalidateAll } from '$app/navigation';
import NProgress from 'nprogress';
import type { SimState } from './types';
export const live = $state<{ at: number; busy: boolean; connected: boolean; sim: SimState | null }>({ at: Date.now(), busy: false, connected: false, sim: null });
/** Muat ulang oleh pengguna: ada garis progres. */
export async function refresh() {
	live.busy = true; NProgress.start();
	try { await Promise.all([invalidateAll(), new Promise((r) => setTimeout(r, 450))]); } finally { live.busy = false; live.at = Date.now(); NProgress.done(); }
}
/** Muat ulang karena data baru masuk: diam-diam, paling sering sekali per detik, dan ditunda selama tab tidak terlihat. */
let t: ReturnType<typeof setTimeout> | undefined, jalan = false, lagi = false, tunda = false, terakhir = 0;
export function segarkan() {
	if (document.hidden) { if (!tunda) { tunda = true; document.addEventListener('visibilitychange', () => { tunda = false; segarkan(); }, { once: true }); } return; }
	if (jalan) { lagi = true; return; }
	if (t) return;
	t = setTimeout(async () => {
		t = undefined; jalan = true;
		try { await invalidateAll(); live.at = terakhir = Date.now(); } finally { jalan = false; if (lagi) { lagi = false; segarkan(); } }
	}, Math.max(120, 1000 - (Date.now() - terakhir)));
}
