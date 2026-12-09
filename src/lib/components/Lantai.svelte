<script lang="ts">
	import type { Batas, Cell, State } from '#lib/types.js';
	import { SLOT, TUNGGU, tglWIB } from '#lib/jadwal.js';
	import { LABEL, kuat } from '#lib/status.js';
	import { angka, jam, tgl } from '#lib/format.js';
	import { C, FONT, axis, tooltip } from '#lib/chart.js';
	import EChart from './EChart.svelte';
	import Ikon from './Ikon.svelte';
	import Pil from './Pil.svelte';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	type D = { batas: Batas; riwayat: [string, number | null][]; biasa: { unduh: number | null; unggah: number | null; sinyal: number | null }; ok: number | null; tes: number; terakhir: { t: string; p: string; s: State; u: number | null; ke: number; lemah: boolean; jenis: string }[] };
	let { hariIni, tanggal, putaran, lantai, cell, hari, versi, onpindah, ontutup, onbuka }: { hariIni: string; tanggal: string; putaran: string; lantai: number; cell: Cell; hari: Cell[]; versi: unknown; onpindah: (l: number) => void; ontutup: () => void; onbuka: (t: string, p: string) => void } = $props();
	let d = $state.raw<D | null>(null);
	$effect(() => { void versi; let off = false; fetch(`/api/detail?t=${tanggal}&p=${encodeURIComponent(putaran)}&l=${lantai}`).then((r) => (r.ok ? r.json() : null)).then((x) => { if (!off && x) d = x; }).catch(() => {}); return () => { off = true; }; });
	const h = $derived(cell.h && !cell.h.gagal_di ? cell.h : null);
	const opsi = $derived(d ? { animationDuration: 400, grid: { left: 36, right: 12, top: 12, bottom: 22 }, tooltip: { ...tooltip, trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: C.grey } }, formatter: (p: { axisValue: string; value: number | null }[]) => `<b>${p[0].value == null ? 'Tidak ada data' : `${angka(p[0].value)} Mbps`}</b><br/><span style="color:${C.muted}">${tgl(p[0].axisValue)}</span>` },
		xAxis: { type: 'category', boundaryGap: false, data: d.riwayat.map((r) => r[0]), ...axis, axisLabel: { ...axis.axisLabel, formatter: (v: string) => tgl(v), hideOverlap: true } }, yAxis: { type: 'value', min: 0, splitNumber: 3, ...axis },
		series: [{ type: 'line', data: d.riwayat.map((r) => r[1]), symbol: 'circle', symbolSize: 8, showSymbol: false, areaStyle: { color: 'rgba(0,162,233,.09)' }, lineStyle: { width: 2, color: C.deep }, itemStyle: { color: C.deep }, markLine: { silent: true, symbol: 'none', lineStyle: { color: C.cek, type: 'solid', width: 1 }, label: { formatter: 'batas', position: 'insideStartTop', color: C.muted, fontFamily: FONT, fontSize: 10 }, data: [{ yAxis: d.batas.unduh }] } }] } : null);
	// Apa yang terjadi dan kapan dites lagi. Hub tidak bisa meminta mini PC mengetes di luar jadwal ini.
	const jejak = $derived.by(() => {
		const o: { jam: string; t: string; s: 'ya' | 'tidak' | 'nanti' }[] = [], j = cell.h, kini = tanggal === hariIni;
		if (cell.state === 'tunggu') return [{ jam: jam(cell.slot), t: 'Jadwal tes', s: 'nanti' as const }];
		if (cell.state === 'jalan') o.push({ jam: jam(cell.slot), t: 'Slot sedang berjalan', s: 'nanti' });
		if (cell.state === 'lapor') o.push({ jam: jam(cell.slot + SLOT + TUNGGU), t: 'Batas laporan ditunggu', s: 'nanti' });
		if (j && !j.gagal_di) { if (j.percobaan > 1) o.push({ jam: jam(cell.slot), t: `Percobaan 1 berhenti di ${j.awal ?? 'tengah jalan'}`, s: 'tidak' }); o.push({ jam: jam(j.waktu), t: `Percobaan ${j.percobaan} berhasil`, s: 'ya' }); if (cell.susulan) o.push({ jam: jam(j.diterima), t: 'Laporan diterima, menyusul', s: 'ya' }); }
		if (cell.state === 'gagal') { o.push(cell.jenis === 'tes' ? { jam: jam(j!.waktu), t: `Percobaan ${j!.percobaan} berhenti di ${j!.gagal_di}`, s: 'tidak' } : { jam: jam(cell.slot + SLOT + TUNGGU), t: 'Laporan belum masuk, dinyatakan gagal', s: 'tidak' }); if (cell.susulan && j) o.push({ jam: jam(j.diterima), t: `Catatan menyusul: berhenti di ${j.gagal_di}`, s: 'tidak' }); }
		if (kini && cell.state !== 'nihil' && cell.berikut) o.push({ jam: jam(cell.berikut), t: tglWIB(cell.berikut) === tanggal ? 'Tes berikutnya' : 'Tes berikutnya, besok', s: 'nanti' });
		return o;
	});
	const UKUR = $derived(h && d ? [{ n: 'Unduh', v: h.unduh!, b: d.batas.unduh, biasa: d.biasa.unduh, u: 'Mbps' }, { n: 'Unggah', v: h.unggah!, b: d.batas.unggah, biasa: d.biasa.unggah, u: 'Mbps' }] : []);
	const lebar = (v: number | null, m: number) => `${Math.max(0, Math.min(100, ((v ?? 0) / m) * 100))}%`;
</script>
<div class="panel-l penuh">
	<div class="row-between"><button class="btn sm" onclick={ontutup}><ArrowLeft size={14} />Kembali</button><div class="row" style="gap: 4px"><button class="btn sm" aria-label="Lantai di atasnya" disabled={lantai >= 16} onclick={() => onpindah(lantai + 1)}><ChevronUp size={14} /></button><button class="btn sm" aria-label="Lantai di bawahnya" disabled={lantai <= 1} onclick={() => onpindah(lantai - 1)}><ChevronDown size={14} /></button></div></div>
	<div class="row-between" style="align-items: flex-end"><div><h2>Lantai {lantai}</h2><div class="muted small">Putaran {putaran}, slot {jam(cell.slot)}–{jam(cell.slot + SLOT)}</div></div>{#if d?.ok != null}<div class="right"><b class="num" style="font-size: 18px">{angka(d.ok, 0)}%</b><div class="muted xsmall">OK, 30 hari</div></div>{/if}</div>
	<div><Pil s={cell.state} teks={cell.jenis === 'lapor' ? 'Gagal: laporan tidak masuk' : cell.jenis === 'tes' ? 'Gagal: tes tidak selesai' : undefined} /></div>
	{#if cell.alasan}<p class="alasan">{cell.alasan}</p>{/if}
	{#if h && d}<div class="ukur-l2">{#each UKUR as m (m.n)}{@const mk = Math.max(m.v, m.biasa ?? 0, m.b) * 1.08}<div><div class="row-between"><span>{m.n}</span><b class="num">{angka(m.v)} <small>{m.u}</small></b></div><div class="meter" class:kurang={m.v < m.b}><i style="width: {lebar(m.v, mk)}"></i><u style="left: {lebar(m.b, mk)}" title="Batas {angka(m.b)}"></u>{#if m.biasa}<s style="left: {lebar(m.biasa, mk)}" title="Rata-rata 30 hari putaran {putaran}: {angka(m.biasa)}"></s>{/if}</div><div class="row-between xsmall muted"><span>batas {angka(m.b)}</span><span>{m.biasa ? `rata-rata 30 hari ${angka(m.biasa)}` : ''}</span></div></div>{/each}
		<div><div class="row-between"><span>Sinyal WiFi</span><b>{cell.lemah ? 'Lemah' : 'Kuat'}</b></div><div class="meter" class:kurang={cell.lemah}><i style="width: {kuat(h.sinyal)}%"></i><u style="left: {kuat(d.batas.sinyal)}%" title="Batas lemah"></u>{#if d.biasa.sinyal}<s style="left: {kuat(d.biasa.sinyal)}%" title="Rata-rata 30 hari"></s>{/if}</div><div class="row-between xsmall muted"><span>batas lemah</span><span>{d.biasa.sinyal !== null ? `rata-rata 30 hari ${d.biasa.sinyal < d.batas.sinyal ? 'lemah' : 'kuat'}` : ''}</span></div></div></div>{/if}
	{#if jejak.length}<ol class="jejak">{#each jejak as j (j.jam + j.t)}<li class={j.s}><span class="num">{j.jam}</span>{j.t}</li>{/each}</ol>{/if}
	<div class="hari-p">{#each hari as c (c.putaran)}<button class="sel s-{c.state}" class:dipilih={c.putaran === putaran} onclick={() => onbuka(tanggal, c.putaran)} aria-label="Putaran {c.putaran}: {LABEL[c.state]}"><span class="num">{c.putaran}</span><Ikon s={c.state} size={12} /></button>{/each}</div>
	{#if opsi}<div class="isi-sisa"><div class="judul-k">Kecepatan unduh putaran {putaran}, 14 hari (Mbps)</div><div class="wadah-g"><EChart kolom option={opsi} label="Kecepatan unduh lantai {lantai} selama 14 hari" onpick={(p) => onbuka(d!.riwayat[p.dataIndex][0], putaran)} /></div></div>{/if}
	{#if d?.terakhir.length}<div><div class="judul-k row-between"><span>{d.terakhir.length} tes terakhir</span><a href="/riwayat?lantai={lantai}" class="small">Riwayat lantai {lantai}</a></div><div class="dua-belas">{#each d.terakhir as x (x.t + x.p)}<button class="sel s-{x.s}" onclick={() => onbuka(x.t, x.p)} title="{tgl(x.t)} {x.p}: {LABEL[x.s]}{x.u !== null ? `, ${angka(x.u)} Mbps` : ''}{x.ke > 1 && x.u !== null ? ', percobaan ke-2' : ''}" aria-label="{tgl(x.t)} {x.p}: {LABEL[x.s]}"><Ikon s={x.s} size={11} /></button>{/each}</div></div>{/if}
</div>
