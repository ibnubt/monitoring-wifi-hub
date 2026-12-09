<script lang="ts">
	import { untrack } from 'svelte';
	import { flip } from 'svelte/animate';
	import { fly } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { PUTARAN, akhirPutaran, geser, jamWIB } from '#lib/jadwal.js';
	import { LABEL, PENDEK, baca, kuat } from '#lib/status.js';
	import { angka, waktu } from '#lib/format.js';
	import { live, segarkan } from '#lib/live.svelte.js';
	import type { Cell, State } from '#lib/types.js';
	import Ikon from '#lib/components/Ikon.svelte';
	import Jejak from '#lib/components/Jejak.svelte';
	import Lantai from '#lib/components/Lantai.svelte';
	import Simulasi from '#lib/components/Simulasi.svelte';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	let { data } = $props();
	let pilih = $state(untrack(() => data.pilih)), saring = $state<'semua' | 'perlu'>('semua'), urut = $state('l'), naik = $state(false);
	const r = $derived(data.r), kini = $derived(r.tanggal === data.hariIni), sim = $derived(live.sim ?? data.sim), simIni = $derived(sim.aktif && sim.tanggal === r.tanggal);
	const grid = $derived(r.grid.map((k, i) => (simIni && sim.putaran === PUTARAN[i] ? k.map((c): Cell => (c.lantai === sim.lantai && !c.h ? { ...c, state: 'jalan' } : c.state === 'jalan' ? { ...c, state: c.slot > sim.jam ? 'tunggu' : 'lapor' } : c)) : k)));
	const ip = $derived(PUTARAN.indexOf(data.putaran as never)), b = $derived(baca(grid[ip], kini));
	const url = (q: Record<string, string | undefined>) => { const u = new URL(page.url.href); for (const [k, v] of Object.entries(q)) v ? u.searchParams.set(k, v) : u.searchParams.delete(k); return u.pathname + u.search; };
	const pindah = (q: Record<string, string | undefined>) => goto(url(q), { reset: false, replace: true });
	const keTgl = (t: string) => pindah({ t: t === data.hariIni ? undefined : t, p: undefined, l: undefined });
	const buka = (l: number, p: string) => { pilih = pilih === l && p === data.putaran ? 0 : l; if (p !== data.putaran) pindah({ p, l: undefined }); };
	const perlu = (l: number) => grid.some((k) => ['cek', 'gagal'].includes(k[l - 1].state));
	const angkaC = (l: number, k: 'unduh' | 'unggah' | 'sinyal') => { const h = grid[ip][l - 1].h; return h && !h.gagal_di ? h[k] : null; };
	const N: Record<string, (x: (typeof r.baris)[number]) => number> = { l: (x) => x.l, unduh: (x) => angkaC(x.l, 'unduh') ?? -1, unggah: (x) => angkaC(x.l, 'unggah') ?? -1, sinyal: (x) => angkaC(x.l, 'sinyal') ?? -999, rata: (x) => x.unduh ?? -1, ok: (x) => x.ok ?? -1, dua: (x) => x.dua, akhir: (x) => x.terakhir ?? 0 };
	const baris = $derived(r.baris.filter((x) => saring === 'semua' || perlu(x.l)).sort((x, y) => (N[urut](x) - N[urut](y)) * (naik ? 1 : -1) || y.l - x.l)), jumlahPerlu = $derived(r.baris.filter((x) => perlu(x.l)).length);
	const sortir = (k: string) => { if (urut === k) naik = !naik; else { urut = k; naik = k !== 'l' && k !== 'akhir' && k !== 'dua'; } };
	const KOL: [string, string][] = [['unduh', 'Unduh'], ['unggah', 'Unggah'], ['sinyal', 'Sinyal'], ['rata', 'Unduh 14 hari'], ['ok', 'OK 30 hari'], ['dua', 'Berhasil diulang'], ['akhir', 'Laporan terakhir']];
	const LEG: State[] = ['ok', 'cek', 'gagal', 'tunggu'];
</script>
<svelte:window onkeydown={(e) => { if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return; if (e.key === 'Escape') pilih = 0; else if (pilih && e.key === 'ArrowUp') pilih = Math.min(16, pilih + 1); else if (pilih && e.key === 'ArrowDown') pilih = Math.max(1, pilih - 1); else return; e.preventDefault(); }} />
<div class="alat-h">{#if data.demo}<Simulasi {sim} skenario={data.skenario} putaran={data.putaran} onmulai={(p) => { pilih = 0; pindah({ t: undefined, p, l: undefined }); }} onreset={() => { pilih = 0; pindah({ t: undefined, p: undefined, l: undefined }).then(segarkan); }} />{/if}<button class="btn sm" aria-label="Hari sebelumnya" disabled={r.tanggal <= data.pertama} onclick={() => keTgl(geser(r.tanggal, -1))}><ChevronLeft size={15} /></button><input class="input tgl" type="date" aria-label="Tanggal" value={r.tanggal} min={data.pertama} max={data.hariIni} onchange={(e) => e.currentTarget.value && keTgl(e.currentTarget.value)} /><button class="btn sm" aria-label="Hari berikutnya" disabled={kini} onclick={() => keTgl(geser(r.tanggal, 1))}><ChevronRight size={15} /></button></div>
<div class="lantai-r" class:ada={!!pilih}>
	<section class="card tabel-k">
		<div class="tk-atas"><div class="baca-1 {b.nada}" aria-live="polite"><b>{b.ok} dari {b.pasang || 16} OK</b><span>{simIni && sim.lantai ? `Lantai ${sim.lantai}, percobaan ${sim.percobaan}. ` : ''}{b.isi.join(' ')}</span></div><div class="seg kecil" role="group" aria-label="Saring lantai"><button class:on={saring === 'semua'} aria-pressed={saring === 'semua'} onclick={() => (saring = 'semua')}>Semua lantai</button><button class:on={saring === 'perlu'} aria-pressed={saring === 'perlu'} onclick={() => (saring = 'perlu')}>Perlu perhatian ({jumlahPerlu})</button></div></div>
		<div class="tb" role="table" aria-label="Status dan ukuran 16 lantai" style="--n: {Math.max(16, baris.length)}">
			<div class="tr th" role="row"><button role="columnheader" aria-sort={urut === 'l' ? (naik ? 'ascending' : 'descending') : 'none'} class:on={urut === 'l'} onclick={() => sortir('l')}>Lantai{urut === 'l' ? (naik ? ' ↑' : ' ↓') : ''}</button>{#each PUTARAN as p (p)}<button role="columnheader" class="put-h" class:pakai={p === data.putaran} aria-current={p === data.putaran} onclick={() => pindah({ p, l: undefined })}>{p}<small>s.d. {jamWIB(akhirPutaran(r.tanggal, p))}</small></button>{/each}{#each KOL as [k, n] (k)}<button role="columnheader" class="kol-{k}" aria-sort={urut === k ? (naik ? 'ascending' : 'descending') : 'none'} class:on={urut === k} onclick={() => sortir(k)}>{n}{urut === k ? (naik ? ' ↑' : ' ↓') : ''}</button>{/each}</div>
			{#each baris as x (x.l)}{@const u = angkaC(x.l, 'unduh')}{@const g = angkaC(x.l, 'unggah')}{@const s = angkaC(x.l, 'sinyal')}
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<div class="tr" role="row" tabindex="-1" class:dipilih-b={pilih === x.l} animate:flip={{ duration: 260 }} onclick={() => buka(x.l, data.putaran)}><b class="num nomor" role="cell">{x.l}</b>{#each grid as k, i (PUTARAN[i])}{@const c = k[x.l - 1]}<span role="cell"><button class="sel s-{c.state}" class:kol-redup={i !== ip} class:dipilih={pilih === x.l && i === ip} onclick={(e) => { e.stopPropagation(); buka(x.l, c.putaran); }} aria-label="Lantai {x.l} putaran {c.putaran}: {LABEL[c.state]}"><Ikon s={c.state} size={12} /><span class="tks">{PENDEK[c.state]}</span></button></span>{/each}
					<span role="cell" class="kol-unduh num" class:kur={u !== null && u < r.batas.unduh}>{angka(u)}{#if u !== null}<small>Mbps</small>{/if}</span><span role="cell" class="kol-unggah num" class:kur={g !== null && g < r.batas.unggah}>{angka(g)}{#if g !== null}<small>Mbps</small>{/if}</span><span role="cell" class="kol-sinyal">{#if s !== null}<span class="sny" class:kur={s < r.batas.sinyal}><i style="width: {kuat(s)}%"></i></span><em class:kur={s < r.batas.sinyal}>{s < r.batas.sinyal ? 'Lemah' : 'Kuat'}</em>{:else}—{/if}</span><span role="cell" class="kol-rata"><span class="jw"><Jejak data={x.jejak} batas={r.batas.unduh} /></span><em class="num">{angka(x.unduh)}</em></span><span role="cell" class="kol-ok"><span class="pita">{#if x.ok !== null}<i class="w-ok" style="flex: {x.ok}"></i>{#if x.cek}<i class="w-cek" style="flex: {(x.cek / x.tes) * 100}"></i>{/if}{#if x.gagal}<i class="w-gagal" style="flex: {(x.gagal / x.tes) * 100}"></i>{/if}{/if}</span><em class="num">{angka(x.ok)}%</em></span><span role="cell" class="kol-dua num">{x.dua}<small>dari {x.tes}</small></span><span role="cell" class="kol-akhir num">{waktu(x.terakhir)}</span></div>{/each}
		</div>
		<div class="ket">{#each LEG as s (s)}<span><i class="pil s-{s} ik"><Ikon {s} size={10} /></i>{LABEL[s]}</span>{/each}<span><i style="background: #e8a400; height: 2px"></i>Batas unduh {r.batas.unduh} Mbps</span><span class="ket-kanan">Klik baris untuk detail, klik judul kolom untuk mengurutkan</span></div>
	</section>
	{#if pilih}<aside class="card penuh-k" in:fly={{ x: 24, duration: 220 }}><Lantai hariIni={data.hariIni} tanggal={r.tanggal} putaran={data.putaran} lantai={pilih} cell={grid[ip][pilih - 1]} hari={grid.map((k) => k[pilih - 1])} versi={r} onpindah={(l) => (pilih = l)} ontutup={() => (pilih = 0)} onbuka={(t, p) => pindah({ t: t === data.hariIni ? undefined : t, p, l: undefined })} /></aside>{/if}
</div>
