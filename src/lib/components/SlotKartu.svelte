<script lang="ts">
	// Hitung mundur tes. Detiknya hanya menggambar ulang kartu ini, dan berhenti saat tab tidak terlihat.
	import { onMount } from 'svelte';
	import { LANGKAH, PUTARAN, SLOT, akhirPutaran, geser, slotMs } from '#lib/jadwal.js';
	import { jam } from '#lib/format.js';
	import type { SimState } from '#lib/types.js';
	let { tanggal, sim }: { tanggal: string; sim: SimState | null } = $props();
	let now = $state(0);
	onMount(() => { const d = () => { if (!document.hidden) now = Date.now(); }; d(); const i = setInterval(d, 1000); document.addEventListener('visibilitychange', d); return () => { clearInterval(i); document.removeEventListener('visibilitychange', d); }; });
	const slot = $derived.by(() => {
		for (const x of PUTARAN) { const a = slotMs(tanggal, x, 1), z = akhirPutaran(tanggal, x); if (now >= a && now < z) { const l = Math.floor((now - a) / SLOT) + 1; return { p: x, l, mulai: slotMs(tanggal, x, l), jalan: true, sisa: slotMs(tanggal, x, l) + SLOT - now }; } if (now < a) return { p: x, l: 1, mulai: a, jalan: false, sisa: a - now }; }
		const a = slotMs(geser(tanggal, 1), PUTARAN[0], 1); return { p: PUTARAN[0], l: 1, mulai: a, jalan: false, sisa: a - now };
	});
	const durasi = (ms: number) => { const d = Math.max(0, Math.round(ms / 1000)), h = Math.floor(d / 3600), m = Math.floor((d % 3600) / 60), s = d % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`; };
</script>
{#if sim}<div class="row-between"><span class="sk-n">Simulasi</span><span class="sk-n">putaran {sim.putaran}</span></div><div class="row-between" style="align-items: baseline"><b class="sk-l">{sim.lantai ? `Lantai ${sim.lantai}` : 'Menyiapkan'}</b><b class="sk-s num">{jam(sim.jam)}</b></div><div class="langkah6">{#each LANGKAH as l, i (l)}<i class:lewat={i + 1 < sim.langkah} class:kini={i + 1 === sim.langkah && !sim.gagal} class:x={i + 1 === sim.langkah && sim.gagal}></i>{/each}</div><span class="xsmall muted">{sim.langkah ? `${LANGKAH[sim.langkah - 1]}${sim.gagal ? ' belum berhasil' : ''}, percobaan ${sim.percobaan}` : ''}</span>
{:else if now}<div class="row-between"><span class="sk-n">{slot.jalan ? 'Sedang dites' : 'Tes berikutnya'}</span><span class="sk-n">putaran {slot.p}</span></div><div class="row-between" style="align-items: baseline"><b class="sk-l">Lantai {slot.l}</b><b class="sk-s num">{durasi(slot.sisa)}</b></div><div class="sk-b"><i style="width: {slot.jalan ? 100 - (slot.sisa / SLOT) * 100 : 0}%"></i></div><span class="xsmall muted">{slot.jalan ? `slot ${jam(slot.mulai)}–${jam(slot.mulai + SLOT)}, berikutnya ${slot.l < 16 ? `lantai ${slot.l + 1}` : 'putaran selesai'}` : `${jam(slot.mulai)}, 16 lantai bergiliran 5 menit`}</span>{:else}<div style="height: 74px"></div>{/if}
