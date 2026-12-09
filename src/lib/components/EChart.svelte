<script lang="ts">
	// Grafik ECharts. Tanpa height, grafik mengisi wadahnya.
	// Jangan menyalakan useDirtyRect: bagian grafik hilang setelah hover.
	import { onMount, untrack } from 'svelte';
	import type { ECharts, EChartsCoreOption } from 'echarts/core';
	let { option, height, label, group, onpick, onhover, kolom = false, sorot = -1 }: { option: EChartsCoreOption; height?: number; label: string; group?: string; onpick?: (p: { value: unknown; dataIndex: number; name: string }) => void; onhover?: (i: number) => void; kolom?: boolean; sorot?: number } = $props();
	let node: HTMLDivElement;
	let chart = $state.raw<ECharts | undefined>();
	// Sumbu, skala warna, dan seri lama dibuang dulu. Kalau digabung, batas sumbu grafik sebelumnya terbawa: sumbu terbalik atau batang terpotong.
	const BUANG = { replaceMerge: ['series', 'xAxis', 'yAxis', 'visualMap', 'grid'] };
	let terpasang: EChartsCoreOption | undefined;
	function pasang(c: ECharts, o: EChartsCoreOption) { if (o === terpasang) return; terpasang = o; c.setOption(o, BUANG); (node as HTMLDivElement & { __opsi?: unknown }).__opsi = o; }
	onMount(() => {
		let off = false, ro: ResizeObserver | undefined, c: ECharts | undefined, mq: MediaQueryList | undefined, pustaka: typeof import('#lib/echarts.js').echarts;
		function buka() {
			c = pustaka.init(node, undefined, { renderer: 'canvas' });
			if (group) { c.group = group; pustaka.connect(group); }
			terpasang = undefined; pasang(c, untrack(() => option));
			if (kolom) { // satu kolom penuh jadi area klik, bukan hanya batang atau titiknya
				const di = (e: { offsetX: number; offsetY: number }) => { const x = [e.offsetX, e.offsetY]; if (!c!.containPixel('grid', x)) return -1; const i = Math.round((c!.convertFromPixel({ gridIndex: 0 }, x) as number[])[0]), n = ((c!.getOption() as { xAxis: { data: unknown[] }[] }).xAxis[0].data ?? []).length; return i >= 0 && i < n ? i : -1; };
				const z = c.getZr(); let akhir = -2;
				z.on('mousemove', (e) => { const i = di(e); z.setCursorStyle(i >= 0 && onpick ? 'pointer' : 'default'); if (i !== akhir) { akhir = i; onhover?.(i); } });
				z.on('globalout', () => { if (akhir !== -1) { akhir = -1; onhover?.(-1); } });
				z.on('click', (e) => { const i = di(e); if (i >= 0) onpick?.({ value: null, dataIndex: i, name: String((c!.getOption() as { xAxis: { data: string[] }[] }).xAxis[0].data[i]) }); });
			} else c.on('click', (p) => onpick?.(p as never));
			(node as HTMLDivElement & { __ec?: ECharts }).__ec = c; chart = c;
			// Pindah ke proyektor atau zoom browser mengubah kerapatan piksel: gambar ulang dengan kerapatan baru.
			mq?.removeEventListener('change', ulang); mq = matchMedia(`(resolution: ${devicePixelRatio}dppx)`); mq.addEventListener('change', ulang);
		}
		function ulang() { c?.dispose(); chart = undefined; if (!off) buka(); }
		import('#lib/echarts.js').then((m) => {
			if (off) return;
			pustaka = m.echarts; buka();
			let w = 0, h = 0; ro = new ResizeObserver(([e]) => { const r = e.contentRect; if (Math.abs(r.width - w) > 0.5 || Math.abs(r.height - h) > 0.5) { w = r.width; h = r.height; c?.resize(); } }); ro.observe(node);
		});
		return () => { off = true; ro?.disconnect(); mq?.removeEventListener('change', ulang); c?.dispose(); chart = undefined; };
	});
	$effect(() => { const o = option; if (chart) pasang(chart, o); });
	// Sorotan dari bagian lain. Semua sorotan lama dilepas dulu, karena urutan batang bisa sudah berubah.
	$effect(() => { const i = sorot, c = chart; void option; if (!c) return; const t = setTimeout(() => { c.dispatchAction({ type: 'downplay', seriesIndex: 0 }); if (i >= 0) c.dispatchAction({ type: 'highlight', seriesIndex: 0, dataIndex: i }); }, 60); return () => clearTimeout(t); });
</script>
<div class="grafik" style:height={height ? `${height}px` : undefined} bind:this={node} role="img" aria-label={label}></div>
<style>.grafik { width: 100%; height: 100%; min-width: 0; min-height: 0; }</style>
