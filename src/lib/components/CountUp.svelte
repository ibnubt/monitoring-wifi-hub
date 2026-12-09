<script lang="ts">
	import { untrack } from 'svelte';
	import { angka } from '#lib/format.js';
	let { value }: { value: number } = $props();
	let shown = $state(0), bump = $state(false), first = true;
	$effect(() => {
		const target = value, from = first ? 0 : untrack(() => shown), was = first; first = false;
		if (!was && target !== from) { bump = true; setTimeout(() => (bump = false), 700); }
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) { shown = target; return; }
		let tw: { kill: () => void } | undefined, off = false;
		import('gsap').then(({ gsap }) => { if (off) return; const o = { v: from }; tw = gsap.to(o, { v: target, duration: was ? 0.8 : 0.35, ease: 'power2.out', onUpdate: () => (shown = o.v) }); });
		return () => { off = true; tw?.kill(); };
	});
</script>
<span class="countup" class:bump>{angka(shown)}</span>
