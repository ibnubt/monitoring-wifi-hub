<script lang="ts">
	// Garis waktu satu hari: geser untuk melihat keadaan gedung pada jam itu, atau putar ulang.
	import { onDestroy } from 'svelte';
	import { MENIT, PUTARAN, TUNGGU, akhirPutaran, jamWIB, slotMs } from '#lib/jadwal.js';
	import Play from '@lucide/svelte/icons/play';
	import Pause from '@lucide/svelte/icons/pause';
	let { tanggal, kini, T, terkunci, onubah }: { tanggal: string; kini: number; T: number | null; terkunci: boolean; onubah: (t: number | null, dari?: number) => void } = $props();
	const A = $derived(slotMs(tanggal, PUTARAN[0], 1)), Z = $derived(akhirPutaran(tanggal, PUTARAN[2]) + TUNGGU), maks = $derived(Math.max(A, Math.min(Z, kini))), nilai = $derived(T ?? maks), pos = (t: number) => ((t - A) / (Z - A)) * 100;
	let main = $state(false), raf = 0, lalu = 0, jamMain = 0;
	function langkah(n: number) {
		if (!main) return; const dt = Math.min(0.05, (n - lalu) / 1000); lalu = n;
		let t = jamMain + dt * 18 * MENIT; // satu putaran kira-kira 5 detik
		for (let i = 0; i < 2; i++) { const s = akhirPutaran(tanggal, PUTARAN[i]) + TUNGGU, b = slotMs(tanggal, PUTARAN[i + 1], 1); if (t > s && t < b) t = b; }
		const dari = jamMain; jamMain = t;
		if (t >= maks) { main = false; onubah(null, dari); return; }
		onubah(t, dari); raf = requestAnimationFrame(langkah);
	}
	function putar() { if (main) { main = false; return; } jamMain = T === null || T >= maks - MENIT ? A : T; onubah(jamMain, jamMain); main = true; lalu = performance.now(); raf = requestAnimationFrame(langkah); }
	$effect(() => { if (terkunci) main = false; });
	onDestroy(() => { main = false; if (typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(raf); });
</script>
<div class="lini" class:terkunci>
	<button class="lini-m" onclick={putar} disabled={terkunci || maks <= A} aria-label={main ? 'Jeda' : 'Putar ulang hari ini'} title={main ? 'Jeda' : 'Putar ulang hari ini'}>{#if main}<Pause size={15} />{:else}<Play size={15} />{/if}</button>
	<div class="lini-r"><div class="lini-j">{#each PUTARAN as p (p)}<i style="left: {pos(slotMs(tanggal, p, 1))}%; width: {pos(akhirPutaran(tanggal, p)) - pos(slotMs(tanggal, p, 1))}%"><span>{p}</span></i>{/each}<b style="width: {Math.min(100, Math.max(0, pos(nilai)))}%"></b></div>
		<input type="range" min={A} max={Z} step={MENIT} value={nilai} disabled={terkunci || maks <= A} aria-label="Jam yang dilihat" aria-valuetext={jamWIB(nilai)} oninput={(e) => { main = false; const v = Math.min(maks, Number(e.currentTarget.value)); e.currentTarget.value = String(v); onubah(v >= maks - MENIT ? null : v); }} /></div>
	<button class="lini-l" class:on={T === null} onclick={() => { main = false; onubah(null); }} disabled={terkunci}>{T === null ? 'Terkini' : jamWIB(T)}</button>
</div>
