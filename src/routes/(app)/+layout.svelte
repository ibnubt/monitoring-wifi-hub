<script lang="ts">
	import { onMount } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { afterNavigate } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import { live, segarkan } from '#lib/live.svelte.js';
	import { jam } from '#lib/format.js';
	import type { Kabar } from '#lib/types.js';
	import Settings from '@lucide/svelte/icons/settings';
	import LogOut from '@lucide/svelte/icons/log-out';
	let { data, children } = $props();
	let lebarKanan = $state(200);
	afterNavigate(() => { live.at = Date.now(); });
	// Satu koneksi langsung per browser (Web Locks + BroadcastChannel), supaya banyak tab tidak menghabiskan jatah koneksi.
	function terima(raw: string) {
		const k = JSON.parse(raw) as Kabar;
		if (k.sim) { const selesai = live.sim?.aktif && !k.sim.aktif; live.sim = k.sim; if (selesai) segarkan(); return; }
		if (k.text) (k.baik ? toast.success : toast.warning)(k.text, { duration: 5000 });
		segarkan();
	}
	onMount(() => {
		const ch = 'BroadcastChannel' in window ? new BroadcastChannel('wifi-live') : null;
		let es: EventSource | null = null, lepas = () => {}, putus = false;
		if (ch) ch.onmessage = (e) => { if (e.data === 'tanya') { if (es) ch.postMessage(live.connected ? 'open' : 'down'); } else if (e.data === 'open') live.connected = true; else if (e.data === 'down') live.connected = false; else terima(e.data); };
		const buka = () => {
			es = new EventSource('/api/events');
			es.onopen = () => { live.connected = true; ch?.postMessage('open'); if (putus) { putus = false; segarkan(); } };
			es.onerror = () => { live.connected = false; putus = true; ch?.postMessage('down'); };
			es.onmessage = (e) => { ch?.postMessage(e.data); terima(e.data); };
		};
		if (navigator.locks && ch) { ch.postMessage('tanya'); navigator.locks.request('wifi-live', () => new Promise<void>((r) => { lepas = r; buka(); })).catch(() => {}); } else buka();
		const tutup = () => { es?.close(); es = null; lepas(); }, kembali = (e: PageTransitionEvent) => { if (e.persisted) location.reload(); };
		addEventListener('pagehide', tutup); addEventListener('pageshow', kembali);
		return () => { removeEventListener('pagehide', tutup); removeEventListener('pageshow', kembali); tutup(); ch?.close(); live.connected = false; live.sim = null; };
	});
</script>
<header class="atas"><a class="merek" href="/"><img class="dan" src="/brand/danantara.png" alt="Danantara Indonesia" /><img src="/brand/plniconplus.png" alt="PLN Icon Plus" /><b>Pemantauan WiFi per Lantai</b></a>
	<nav aria-label="Navigasi utama">{#each [['/', 'Ringkasan'], ['/lantai', 'Per lantai'], ['/riwayat', 'Riwayat']] as [h, n] (h)}<a href={h} class:on={page.url.pathname === h} aria-current={page.url.pathname === h ? 'page' : undefined}>{n}</a>{/each}</nav>
	<div class="kanan" bind:clientWidth={lebarKanan}>{#if data.demo}<span class="contoh"><b>Data contoh</b><span class="panjang">, bukan hasil pengukuran</span></span>{/if}<span class="small muted langsung"><span class="dot" class:live={live.connected} class:demo={!live.connected}></span>{live.connected ? `Diperbarui ${jam(live.at)}` : 'Menyambung…'}</span><a class="btn ghost sm" href="/pengaturan" aria-label="Pengaturan" title="Pengaturan"><Settings size={17} /></a><form method="POST" action="/logout"><button class="btn ghost sm" aria-label="Keluar" title="Keluar"><LogOut size={17} /></button></form></div></header>
<main class="isi" style="--kanan: {lebarKanan}px" class:dim={!!navigating.to && navigating.to.url.pathname !== page.url.pathname}>{@render children()}</main>
