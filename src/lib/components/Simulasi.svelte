<script lang="ts">
	import { untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { PUTARAN } from '#lib/jadwal.js';
	import type { SimState } from '#lib/types.js';
	import Play from '@lucide/svelte/icons/play';
	import Square from '@lucide/svelte/icons/square';
	let { sim, skenario, putaran, onmulai, onreset }: { sim: SimState; skenario: Record<string, string>; putaran: string; onmulai: (p: string) => void; onreset: () => void } = $props();
	let skn = $state('gagal'), p = $state(untrack(() => putaran)), sibuk = $state(false), el = $state<HTMLDetailsElement>();
	async function kirim(b: object) {
		sibuk = true;
		try { const r = await fetch('/api/simulasi', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); if (!r.ok) throw new Error((await r.json().catch(() => null))?.message); return true; }
		catch (e) { toast.error((e as Error).message || 'Belum berhasil diproses'); return false; } finally { sibuk = false; }
	}
	const tutup = () => { if (el) el.open = false; };
</script>
<svelte:window onclick={(e) => { if (el?.open && !el.contains(e.target as Node)) tutup(); }} onkeydown={(e) => e.key === 'Escape' && tutup()} />
{#if sim.aktif}<button class="btn" disabled={sibuk} onclick={() => kirim({ aksi: 'henti' })}><Square size={14} />Hentikan simulasi</button>
{:else}<details class="simul" bind:this={el}><summary class="btn"><Play size={14} />Simulasi</summary><div class="card simul-p">
	<label class="field"><span>Keadaan</span><select class="input" bind:value={skn}>{#each Object.entries(skenario) as [k, v] (k)}<option value={k}>{v}</option>{/each}</select></label>
	<div class="field"><span>Putaran</span><div class="seg">{#each PUTARAN as x (x)}<button class:on={p === x} onclick={() => (p = x)}>{x}</button>{/each}</div></div>
	<div class="row"><button class="btn primary" style="flex: 1" disabled={sibuk} onclick={async () => { if (await kirim({ putaran: p, skenario: skn })) { tutup(); onmulai(p); } }}>Jalankan</button><button class="btn" disabled={sibuk} onclick={async () => { if (await kirim({ aksi: 'reset' })) { tutup(); toast.success('Data contoh dikembalikan ke awal'); onreset(); } }}>Reset</button></div>
</div></details>{/if}
