<script lang="ts">
	import '../app.css';
	import 'nprogress/nprogress.css';
	import { navigating } from '$app/state';
	import { Toaster } from 'svelte-sonner';
	import NProgress from 'nprogress';
	let { children } = $props();
	NProgress.configure({ showSpinner: false, trickleSpeed: 120, minimum: 0.12 });
	$effect(() => { if (navigating.to) NProgress.start(); else NProgress.done(); });
</script>
<svelte:head><link rel="icon" href="/favicon.ico" sizes="any" /><link rel="icon" type="image/png" sizes="32x32" href="/brand/pln-ikon-32.png" /><link rel="apple-touch-icon" href="/brand/pln-ikon-180.png" /><title>Pemantauan WiFi per Lantai</title></svelte:head>
<Toaster position="top-center" richColors closeButton toastOptions={{ style: 'font-family: var(--font)' }} />
{@render children()}
