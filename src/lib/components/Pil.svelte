<script lang="ts">
	// Status selalu ikon + warna + teks, tidak pernah warna saja.
	import type { State } from '#lib/types.js';
	import { LABEL } from '#lib/status.js';
	import Ikon from './Ikon.svelte';
	let { s, teks }: { s: State; teks?: string } = $props();
</script>
<span class="pil s-{s}"><Ikon {s} />{teks ?? LABEL[s]}</span>
