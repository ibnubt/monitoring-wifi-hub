<script lang="ts">
	// Garis kecil tanpa sumbu. Nilai kosong memutus garis.
	let { data, w = 96, h = 26, warna = '#075a72', batas, isi = false, rentang = 0 }: { data: (number | null)[]; w?: number; h?: number; warna?: string; batas?: number; isi?: boolean; rentang?: number } = $props();
	const v = $derived(data.filter((x): x is number => x !== null)), lo = $derived(Math.min(Math.min(...v, batas ?? Infinity), Math.max(...v, batas ?? -Infinity) - rentang)), hi = $derived(Math.max(...v, batas ?? -Infinity)), y = (x: number) => h - 3 - ((x - lo) / (hi - lo || 1)) * (h - 6), X = (i: number) => (data.length > 1 ? 2 + (i / (data.length - 1)) * (w - 4) : w / 2);
	const d = $derived(data.reduce((o, x, i) => (x === null ? o : `${o}${i && data[i - 1] !== null ? 'L' : 'M'}${X(i).toFixed(1)},${y(x).toFixed(1)}`), ''));
	const akhir = $derived(data.findLastIndex((x) => x !== null));
</script>
<svg viewBox="0 0 {w} {h}" preserveAspectRatio="none" aria-hidden="true" class="jj">{#if v.length}{#if batas !== undefined}<line x1="0" x2={w} y1={y(batas)} y2={y(batas)} stroke="#e8a400" stroke-width="1" vector-effect="non-scaling-stroke" />{/if}{#if isi && v.length > 1}<path d="{d}L{X(akhir)},{h}L{X(data.findIndex((x) => x !== null))},{h}Z" fill={warna} opacity=".09" />{/if}<path {d} fill="none" stroke={warna} stroke-width="1.8" vector-effect="non-scaling-stroke" stroke-linejoin="round" />{/if}</svg>
<style>.jj { width: 100%; height: 100%; display: block; overflow: visible; }</style>
