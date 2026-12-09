<script lang="ts">
	import type { State } from '#lib/types.js';
	import Check from '@lucide/svelte/icons/check';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import X from '@lucide/svelte/icons/x';
	import Hourglass from '@lucide/svelte/icons/hourglass';
	import Radio from '@lucide/svelte/icons/radio';
	import Clock from '@lucide/svelte/icons/clock';
	import Minus from '@lucide/svelte/icons/minus';
	let { s, size = 13 }: { s: State; size?: number } = $props();
	const I = { ok: Check, cek: TriangleAlert, gagal: X, lapor: Hourglass, jalan: Radio, tunggu: Clock, nihil: Minus }, Ic = $derived(I[s]);
</script>
<Ic {size} strokeWidth={2.4} aria-hidden="true" />
