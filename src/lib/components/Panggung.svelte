<script lang="ts">
	// Wadah gedung. Versi ringan (SVG) untuk semua komputer. Versi 3D hanya di komputer yang sanggup, atau kalau diminta.
	import { onMount } from 'svelte';
	import type { Component } from 'svelte';
	import { toast } from 'svelte-sonner';
	import type { Cell } from '#lib/types.js';
	import { kartuGrafis, kuat3D, modeTersimpan, simpanMode } from '#lib/ringan.js';
	import { LABEL, kuat } from '#lib/status.js';
	import { angka, jam } from '#lib/format.js';
	import Gedung from './Gedung.svelte';
	import Pil from './Pil.svelte';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Orbit from '@lucide/svelte/icons/orbit';
	let { cells, pilih, sorot, pulsa, biasa, onpilih, onsorot }: { cells: Cell[]; pilih: number; sorot: number; pulsa: { id: number; l: number } | null; biasa: { unduh: number | null }[]; onpilih: (l: number) => void; onsorot: (l: number) => void } = $props();
	let mod = $state.raw<{ Canvas: Component<any>; Isi: Component<any>; buat: (c: HTMLCanvasElement) => unknown } | null>(null), bisa = $state(false), memuat = $state(false), tinggi = $state(480), putar = $state(false), atur = $state(0), tip = $state<{ l: number; x: number; y: number } | null>(null), hidup = true;
	async function nyala() {
		memuat = true;
		try { const [t, g, three] = await Promise.all([import('@threlte/core'), import('./Gedung3D.svelte'), import('three')]); if (hidup) mod = { Canvas: t.Canvas as Component<any>, Isi: g.default as Component<any>, buat: (canvas) => new three.WebGLRenderer({ canvas, alpha: true, antialias: devicePixelRatio < 1.5, powerPreference: 'low-power' }) }; } catch { mod = null; } finally { memuat = false; }
	}
	function ganti(m: '2d' | '3d') { simpanMode(m); tip = null; putar = false; if (m === '2d') mod = null; else void nyala(); }
	function lambat() { if (!mod) return; ganti('2d'); toast.info('Gedung diganti ke versi ringan, karena komputer ini berat menggambar 3D.', { duration: 6000 }); }
	onMount(() => { const kartu = kartuGrafis(); bisa = !!kartu; const m = modeTersimpan(); if (bisa && (m === '3d' || (m === null && kuat3D(kartu)))) { const i = setTimeout(() => void nyala(), 900); return () => { hidup = false; clearTimeout(i); }; } return () => { hidup = false; }; });
	const c = $derived(tip ? cells[tip.l - 1] : null);
	function dariSvg(e: PointerEvent) { const g = (e.target as Element).closest?.('.lt'), l = g ? Number(g.getAttribute('data-l')) : 0; if (l !== (tip?.l ?? 0)) tip = l ? { l, x: e.clientX, y: e.clientY } : null; }
</script>
<div class="panggung" bind:clientHeight={tinggi}>
	{#if mod}<svelte:boundary onerror={() => ganti('2d')}><mod.Canvas renderMode="on-demand" dpr={[1, 1.5]} toneMapping={0} createRenderer={mod.buat}><mod.Isi {cells} {pilih} {sorot} {pulsa} {putar} {atur} {onpilih} onlambat={lambat} onsorot={(l: number, x: number, y: number) => { tip = l ? { l, x, y } : null; onsorot(l); }} /></mod.Canvas></svelte:boundary>
	{:else}<!-- svelte-ignore a11y_no_static_element_interactions --><div class="svg-g" onpointermove={dariSvg} onpointerleave={() => (tip = null)}><Gedung {cells} {pilih} {sorot} baris={Math.max(14, (tinggi - 30) / 16)} {onpilih} {onsorot} /></div>{/if}
	<div class="alat-3d">{#if mod}<button class:on={putar} aria-pressed={putar} onclick={() => (putar = !putar)} title="Putar otomatis" aria-label="Putar otomatis"><Orbit size={15} /></button><button onclick={() => { putar = false; atur++; }} title="Kembalikan sudut pandang" aria-label="Kembalikan sudut pandang"><RotateCcw size={15} /></button>{/if}{#if bisa}<button class="mode" disabled={memuat} onclick={() => ganti(mod ? '2d' : '3d')} title={mod ? 'Pakai versi ringan' : 'Tampilkan 3D'} aria-label={mod ? 'Pakai versi ringan' : 'Tampilkan 3D'}>{memuat ? '…' : mod ? '2D' : '3D'}</button>{/if}</div>
</div>
{#if tip && c}<div class="tip" style="left: {Math.min(tip.x + 16, (typeof innerWidth === 'undefined' ? 1400 : innerWidth) - 240)}px; top: {Math.min(tip.y + 12, (typeof innerHeight === 'undefined' ? 900 : innerHeight) - 170)}px"><div class="tt"><span>Lantai {c.lantai}</span><Pil s={c.state} /></div>
	{#if c.h && !c.h.gagal_di}<dl><dt>Unduh</dt><dd>{angka(c.h.unduh)} Mbps</dd><dt>7 hari sebelumnya</dt><dd>{angka(biasa[c.lantai - 1]?.unduh)} Mbps</dd><dt>Unggah</dt><dd>{angka(c.h.unggah)} Mbps</dd><dt>Sinyal</dt><dd>{c.lemah ? 'Lemah' : 'Kuat'} ({kuat(c.h.sinyal)}%)</dd></dl>{:else}<div class="muted">{c.alasan || (c.state === 'tunggu' ? `Jadwal tes pukul ${jam(c.slot)}` : LABEL[c.state])}</div>{/if}</div>{/if}
