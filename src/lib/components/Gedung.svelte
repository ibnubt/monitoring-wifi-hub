<script lang="ts">
	// Gedung 16 lantai. Tinggi satu lantai = tinggi satu baris grid, jadi keduanya sejajar.
	import type { Cell } from '#lib/types.js';
	import { LABEL } from '#lib/status.js';
	let { cells, pilih = 0, sorot = 0, baris, onpilih, onsorot }: { cells: Cell[]; pilih?: number; sorot?: number; baris: number; onpilih: (l: number) => void; onsorot: (l: number) => void } = $props();
	const cx = 142, w = 196, d = 36, h = 10, n = $derived(cells.length);
	const y = (l: number) => (n - l) * baris + baris / 2 - 3;
	const pts = (a: number[][]) => a.map((p) => p.join(',')).join(' ');
</script>
<svg class="gedung" viewBox="0 -16 262 {n * baris + 34}" width="262" height={n * baris + 34} style="margin-top: -16px" role="group" aria-label="Gedung 16 lantai">
	{#each cells as c (c.lantai)}
		{@const k = y(c.lantai)}
		<g class="lt s-{c.state}" data-l={c.lantai} class:sorot={sorot === c.lantai || pilih === c.lantai} role="button" tabindex="-1" aria-label="Lantai {c.lantai}: {LABEL[c.state]}" onclick={() => onpilih(c.lantai)} onkeydown={(e) => e.key === 'Enter' && onpilih(c.lantai)} onpointerenter={() => onsorot(c.lantai)} onpointerleave={() => onsorot(0)}>
			<polygon class="a" points={pts([[cx - w / 2, k], [cx, k - d / 2], [cx + w / 2, k], [cx, k + d / 2]])} /><polygon class="k" points={pts([[cx - w / 2, k], [cx, k + d / 2], [cx, k + d / 2 + h], [cx - w / 2, k + h]])} /><polygon class="n" points={pts([[cx + w / 2, k], [cx, k + d / 2], [cx, k + d / 2 + h], [cx + w / 2, k + h]])} />
			<rect x={cx - 40} y={k - 3} width="17" height="6.5" rx="1.5" class="pc" /><circle cx={cx + 28} cy={k + 0.5} r="3.8" class="ap" />
			{#if c.state === 'jalan'}<ellipse cx={cx + 28} cy={k} rx="17" ry="8.5" class="gel" />{/if}
			<text x={cx - w / 2 - 12} y={k + 4} text-anchor="end" class="no">{c.lantai}</text>
		</g>
	{/each}
</svg>
