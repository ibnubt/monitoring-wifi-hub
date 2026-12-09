<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { fly } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import { LANGKAH, LANTAI, MENIT, PUTARAN, akhirPutaran, geser, jamWIB, slotMs } from '#lib/jadwal.js';
	import { LABEL, baca, kuat, pada } from '#lib/status.js';
	import { angka, jam, tgl, tglPanjang } from '#lib/format.js';
	import { C, FONT, axis, tooltip } from '#lib/chart.js';
	import { live, segarkan } from '#lib/live.svelte.js';
	import type { Cell } from '#lib/types.js';
	import CountUp from '#lib/components/CountUp.svelte';
	import EChart from '#lib/components/EChart.svelte';
	import Ikon from '#lib/components/Ikon.svelte';
	import Jejak from '#lib/components/Jejak.svelte';
	import Lantai from '#lib/components/Lantai.svelte';
	import Linimasa from '#lib/components/Linimasa.svelte';
	import Panggung from '#lib/components/Panggung.svelte';
	import Simulasi from '#lib/components/Simulasi.svelte';
	import SlotKartu from '#lib/components/SlotKartu.svelte';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import WifiOff from '@lucide/svelte/icons/wifi-off';
	import Gauge from '@lucide/svelte/icons/gauge';
	let { data } = $props();
	let T = $state<number | null>(null), pilih = $state(0), sorot = $state(0), metrik = $state<'unduh' | 'unggah' | 'sinyal'>('unduh'), urut = $state<'lantai' | 'nilai'>('lantai'), tren = $state<'ok' | 'unduh' | 'tepat' | 'dua'>('ok'), pulsa = $state.raw<{ id: number; l: number } | null>(null), now = $state(0);
	const r = $derived(data.r), kini = $derived(r.tanggal === data.hariIni), sim = $derived(live.sim ?? data.sim), simIni = $derived(sim.aktif && sim.tanggal === r.tanggal);
	const p = $derived(simIni ? sim.putaran : T !== null ? (PUTARAN.findLast((x) => slotMs(r.tanggal, x, 1) <= T!) ?? PUTARAN[0]) : r.putaran), ip = $derived(PUTARAN.indexOf(p as never));
	// Satu keadaan untuk semua bagian: langsung, pada jam yang digeser, atau simulasi.
	const grid = $derived(r.grid.map((k, i) => (simIni && sim.putaran === PUTARAN[i] ? k.map((c): Cell => (c.lantai === sim.lantai && !c.h ? { ...c, state: 'jalan' } : c.state === 'jalan' ? { ...c, state: c.slot > sim.jam ? 'tunggu' : 'lapor' } : c)) : T !== null && !simIni ? k.map((c) => pada(c, T!)) : k)));
	const cells = $derived(grid[ip]), b = $derived(baca(cells, kini && T === null)), angkaAda = $derived(cells.filter((c) => c.h && !c.h.gagal_di && c.h.unduh !== null));
	const tuju = (q: { t?: string; p?: string }) => { const u = new URLSearchParams(); const t = q.t ?? r.tanggal; if (t !== data.hariIni) u.set('t', t); if (q.p) u.set('p', q.p); const s = u.toString(); return goto(s ? `/?${s}` : '/', { reset: false, replace: true }); };
	const keTgl = (t: string) => { T = null; return tuju({ t }); };
	const buka = (t: string, x: string) => { T = null; return tuju({ t, p: x }); };
	const klik = (l: number) => { pilih = pilih === l ? 0 : l; };

	// ── Titik laporan yang bergerak dari lantai ke Hub
	let idp = 0; const antre: number[] = []; let jalanAntre = false;
	function kirim(l: number) { antre.push(l); if (jalanAntre) return; jalanAntre = true; const lagi = () => { const x = antre.shift(); if (x === undefined) { jalanAntre = false; return; } pulsa = { id: ++idp, l: x }; setTimeout(lagi, 130); }; lagi(); }
	const kunci = (a: (typeof r.aktivitas)[number]) => `${a.at}|${a.l}|${a.p}|${a.jenis}`;
	let tahu = new Set<string>(), tglTahu = '';
	$effect(() => { const a = r.aktivitas, t = r.tanggal; untrack(() => { const baru = a.filter((x) => !tahu.has(kunci(x))); if (tahu.size && tglTahu === t) for (const x of baru.slice(0, 4).reverse()) if (x.jenis === 'masuk') kirim(x.l); tglTahu = t; tahu = new Set(a.map(kunci)); }); });
	function ubah(t: number | null, dari?: number) { T = t; if (dari !== undefined) for (const k of r.grid) for (const c of k) if (c.h && !c.susulan && c.h.diterima > dari && c.h.diterima <= (t ?? Date.now())) kirim(c.lantai); }
	onMount(() => { now = Date.now(); const i = setInterval(() => { if (!document.hidden) now = Date.now(); }, 30_000); return () => clearInterval(i); });

	const semua = $derived(grid.flat()), hitung = (s: Cell['state']) => semua.filter((c) => c.state === s).length;

	// ── Empat angka utama
	// Tiap kartu: angka, dari berapa tes, dan angka 7 hari sebelumnya pada putaran yang sama. Tanpa panah atau warna penilaian.
	const KPI = $derived([
		{ k: 'ok' as const, n: 'Tes OK', u: '%', d: 0, isi: (a: number | null, n: number) => `${angka(a)} dari ${angka(n)} tes`, def: `Tes OK: unduh minimal ${r.batas.unduh} Mbps, unggah minimal ${r.batas.unggah} Mbps, dan sinyal WiFi kuat.` },
		{ k: 'unduh' as const, n: 'Rata-rata unduh', u: 'Mbps', d: 0, isi: (_: number | null, n: number) => `dari ${angka(n)} tes, batas ${r.batas.unduh}`, def: 'Rata-rata kecepatan unduh dari tes yang selesai. Tes yang gagal tidak dihitung.' },
		{ k: 'tepat' as const, n: 'Laporan tepat waktu', u: '%', d: 0, isi: (a: number | null, n: number) => `${angka(a)} dari ${angka(n)}, ≤ 10 menit`, def: 'Laporan diterima Hub paling lambat 10 menit sejak slot lantai dimulai. Tes yang gagal tetap dihitung kalau laporannya masuk.' },
		{ k: 'dua' as const, n: 'Berhasil diulang', u: '%', d: 1, isi: (a: number | null, n: number) => `${angka(a)} dari ${angka(n)} tes`, def: 'Berhasil diulang: tes gagal di percobaan pertama, lalu berhasil di percobaan kedua dalam slot yang sama.' }
	].map((x) => ({ ...x, ...r.kpi[x.k] })));
	const pembanding = (k: (typeof KPI)[number]) => (k.banding === null ? null : `${angka(k.banding, k.d)}${k.u === '%' ? '%' : ` ${k.u}`}`);
	// ── Grafik per lantai
	const nilai = (c: Cell) => (c.h && !c.h.gagal_di ? (metrik === 'sinyal' ? kuat(c.h.sinyal) : c.h[metrik]) : null), nBiasa = (l: number) => { const x = r.biasa[l - 1]; return metrik === 'sinyal' ? kuat(x.sinyal) : x[metrik]; };
	const urutan = $derived(urut === 'lantai' ? [...LANTAI] : [...LANTAI].sort((x, y) => (nilai(cells[y - 1]) ?? -1) - (nilai(cells[x - 1]) ?? -1)));
	const batasM = $derived(metrik === 'sinyal' ? kuat(r.batas.sinyal)! : r.batas[metrik]);
	const opsiL = $derived({ animationDuration: 400, animationDurationUpdate: 350, animationEasingUpdate: 'cubicOut' as const, grid: { left: metrik === 'sinyal' ? 10 : 38, right: 10, top: 16, bottom: 24 },
		tooltip: { ...tooltip, trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(0,162,233,.07)' } }, formatter: (q: { axisValue: string }[]) => { const l = Number(q[0].axisValue), c = cells[l - 1], v = nilai(c), bi = nBiasa(l), f = (x: number | null) => (x === null ? '—' : metrik === 'sinyal' ? `${x < batasM ? 'Lemah' : 'Kuat'} (${x}%)` : `${angka(x)} Mbps`); return `<b>Lantai ${l}</b> <span style="color:${C.muted}">${LABEL[c.state]}</span><br/><b>${f(v)}</b><br/><span style="color:${C.muted}">7 hari sebelumnya, putaran ${p}: ${f(bi)}</span>`; } },
		xAxis: { type: 'category', data: urutan.map(String), ...axis, axisLabel: { ...axis.axisLabel, interval: 0, color: C.ink, fontWeight: 600 } }, yAxis: { type: 'value', min: 0, max: metrik === 'sinyal' ? 100 : null, splitNumber: 4, ...axis, axisLabel: { ...axis.axisLabel, show: metrik !== 'sinyal' } },
		series: [{ id: 'nilai', type: 'bar', barMaxWidth: 48, barCategoryGap: '26%', data: urutan.map((l) => { const c = cells[l - 1], v = nilai(c); return { name: String(l), value: v, itemStyle: { color: pilih === l ? '#04303f' : v !== null && v < batasM ? C.cek : C.ok, borderRadius: [4, 4, 0, 0], opacity: pilih && pilih !== l ? 0.4 : 1 } }; }), emphasis: { itemStyle: { color: C.blue } }, markLine: { silent: true, symbol: 'none', lineStyle: { color: C.ink, type: 'solid', width: 1, opacity: 0.55 }, label: { formatter: metrik === 'sinyal' ? 'batas lemah' : `batas ${batasM}`, position: 'insideEndTop', distance: 4, color: C.ink, opacity: 1, backgroundColor: '#fff', padding: [3, 6], borderRadius: 4, fontFamily: FONT, fontSize: 10.5, fontWeight: 600 }, data: [{ yAxis: batasM }] } },
			{ id: 'biasa', type: 'scatter', symbol: 'rect', symbolSize: [18, 2.5], silent: true, z: 5, itemStyle: { color: '#e8f4fb', borderColor: '#17212b', borderWidth: 0.8 }, data: urutan.map((l) => nBiasa(l)) }] });
	// ── Grafik 30 hari, isinya mengikuti angka utama yang dipilih
	const H = $derived(r.hari30), juduT = { ok: 'Status tes per hari', unduh: 'Rata-rata unduh per hari (Mbps)', tepat: 'Laporan tepat waktu per hari (%)', dua: 'Tes berhasil diulang per hari (%)' };
	const opsiT = $derived({ animationDuration: 350, animationDurationUpdate: 200, grid: { left: 36, right: 12, top: 12, bottom: 22 }, xAxis: { type: 'category', boundaryGap: tren === 'ok', data: H.map((x) => x.t), ...axis, axisLabel: { ...axis.axisLabel, formatter: (x: string) => tgl(x), hideOverlap: true }, splitLine: { show: false } }, yAxis: { type: 'value', min: tren === 'ok' || tren === 'dua' ? 0 : null, max: tren === 'ok' ? 48 : tren === 'tepat' ? 100 : null, interval: tren === 'ok' ? 12 : null, scale: tren === 'unduh' || tren === 'tepat', splitNumber: 3, ...axis },
		tooltip: { ...tooltip, trigger: 'axis', axisPointer: { type: tren === 'ok' ? 'shadow' : 'line', shadowStyle: { color: 'rgba(0,162,233,.07)' }, lineStyle: { color: C.grey } }, formatter: (q: { dataIndex: number }[]) => { const x = H[q[0].dataIndex]; return `<span style="color:${C.muted}">${tglPanjang(x.t)}</span><br/>` + (tren === 'ok' ? (x.ok + x.cek + x.gagal ? `<b>${x.ok} OK</b>, ${x.cek} perlu dicek, ${x.gagal} gagal` : 'Tidak ada data') : `<b>${angka(r.kpi[tren].jejak[q[0].dataIndex], tren === 'unduh' ? 0 : 1)}${tren === 'unduh' ? ' Mbps' : '%'}</b>`) + `<br/><span style="color:${C.muted}">klik untuk membuka hari ini</span>`; } },
		series: tren === 'ok' ? ([['ok', C.ok], ['cek', C.cek], ['gagal', C.gagal]] as const).map(([k, w]) => ({ id: k, type: 'bar', stack: 's', barCategoryGap: '22%', data: H.map((x) => x[k] || null), itemStyle: { color: w, borderColor: '#fff', borderWidth: 1 }, emphasis: { itemStyle: { opacity: 0.8 } } })) : [{ id: 'garis', type: 'line', data: r.kpi[tren].jejak, symbol: 'circle', symbolSize: 8, showSymbol: false, lineStyle: { width: 2, color: C.deep }, itemStyle: { color: C.deep }, areaStyle: { color: 'rgba(0,162,233,.1)' } }] });
	const P = $derived(r.putaran30), maksP = $derived(Math.max(...P.map((x) => x.unduh ?? 0), 1)), lambatP = $derived([...P].filter((x) => x.unduh !== null).sort((x, y) => x.unduh! - y.unduh!)), hariS = (t: string) => (t === data.hariIni ? 'hari ini' : tgl(t));
</script>
<svelte:window onkeydown={(e) => { if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return; if (e.key === 'Escape') pilih = 0; else if (pilih && e.key === 'ArrowUp') pilih = Math.min(16, pilih + 1); else if (pilih && e.key === 'ArrowDown') pilih = Math.max(1, pilih - 1); else return; e.preventDefault(); }} />
<div class="alat-h">{#if data.demo}<Simulasi {sim} skenario={data.skenario} putaran={p} onmulai={(x) => { pilih = 0; T = null; goto(`/?p=${encodeURIComponent(x)}`, { reset: false, replace: true }); }} onreset={() => { pilih = 0; T = null; goto('/', { reset: false, replace: true }).then(segarkan); }} />{/if}<button class="btn sm" aria-label="Hari sebelumnya" disabled={r.tanggal <= data.pertama} onclick={() => keTgl(geser(r.tanggal, -1))}><ChevronLeft size={15} /></button><input class="input tgl" type="date" aria-label="Tanggal" value={r.tanggal} min={data.pertama} max={data.hariIni} onchange={(e) => e.currentTarget.value && keTgl(e.currentTarget.value)} /><button class="btn sm" aria-label="Hari berikutnya" disabled={kini} onclick={() => keTgl(geser(r.tanggal, 1))}><ChevronRight size={15} /></button></div>
<div class="ruang">
	<section class="g-panel" aria-label="Keadaan gedung">
		<div class="g-atas"><div class="besar"><CountUp value={b.ok} /><span>dari {b.pasang || 16} lantai OK</span></div>
			<div class="g-sub">{simIni ? `Putaran ${sim.putaran}, ${sim.lantai ? `lantai ${sim.lantai} ${LANGKAH[sim.langkah - 1] ?? ''}${sim.gagal ? ' belum berhasil' : ''}, percobaan ${sim.percobaan}` : 'menyiapkan'}` : `${kini ? '' : `${tgl(r.tanggal)}, `}putaran ${p}${T !== null ? `, dilihat pada ${jamWIB(T)}` : ''}${b.tes && b.tes < b.pasang ? `, ${b.tes} lantai sudah dites` : ''}`}</div>
			<div class="g-kal {b.nada}" aria-live="polite">{#each b.isi as x (x)}<p>{x}</p>{/each}</div></div>
		<Panggung {cells} {pilih} {sorot} {pulsa} biasa={r.biasa} onpilih={klik} onsorot={(l) => (sorot = l)} />
		<div class="deret">{#each cells as c (c.lantai)}<button class="pet s-{c.state}" class:pil-on={pilih === c.lantai} class:sor={sorot === c.lantai} onclick={() => klik(c.lantai)} onpointerenter={() => (sorot = c.lantai)} onpointerleave={() => (sorot = 0)} aria-label="Lantai {c.lantai}: {LABEL[c.state]}" aria-pressed={pilih === c.lantai}><span>{c.lantai}</span><Ikon s={c.state} size={11} /></button>{/each}</div>
		<div class="put3">{#each PUTARAN as x, i (x)}{@const k = grid[i]}{@const n = (s: string) => k.filter((c) => c.state === s).length}<button class:on={x === p} aria-pressed={x === p} disabled={simIni} onclick={() => { T = null; tuju({ p: x }); }}><b class="num">{x}</b><span class="pita">{#each [['ok', n('ok')], ['cek', n('cek')], ['gagal', n('gagal')]] as [s, v] (s)}{#if v}<i class="w-{s}" style="flex: {v}"></i>{/if}{/each}{#if k.length - n('ok') - n('cek') - n('gagal') > 0}<i style="flex: {k.length - n('ok') - n('cek') - n('gagal')}"></i>{/if}</span><small>{n('ok') + n('cek') + n('gagal') ? `${n('ok')} OK, ${n('cek')} cek, ${n('gagal')} gagal` : `mulai ${x}`}</small></button>{/each}</div>
		<Linimasa tanggal={r.tanggal} kini={kini ? now || slotMs(r.tanggal, PUTARAN[0], 1) : akhirPutaran(r.tanggal, PUTARAN[2]) + 10 * MENIT} {T} terkunci={simIni} onubah={ubah} />
	</section>

	<div class="kpi4">{#each KPI as k (k.k)}<button class="card kp" class:on={tren === k.k} aria-pressed={tren === k.k} onclick={() => (tren = k.k)} title="{k.def} Pembanding: rata-rata 7 hari sebelumnya pada putaran yang sudah ada hari ini. Klik untuk melihat 30 hari."><span class="kp-n">{k.n}</span><span class="kp-v">{k.v === null ? '—' : angka(k.v, k.d)}<small>{k.u}</small></span><span class="kp-d">{k.jml ? k.isi(k.a, k.jml) : 'belum ada tes'}</span><span class="kp-b">{#if pembanding(k)}<span>7 hari sebelumnya:</span> <b>{pembanding(k)}</b>{:else}belum ada data 7 hari sebelumnya{/if}</span><span class="kp-j"><Jejak data={k.jejak.slice(-14)} isi rentang={k.u === '%' ? 20 : 30} /></span></button>{/each}</div>

	<section class="card per-l"><div class="kepala-k"><h2>{metrik === 'sinyal' ? 'Kekuatan sinyal WiFi per lantai' : `Kecepatan ${metrik} per lantai (Mbps)`}<span>putaran {p}{angkaAda.length ? '' : ', belum ada angka'}</span></h2><div class="row" style="gap: 8px"><div class="seg kecil" role="group" aria-label="Ukuran">{#each [['unduh', 'Unduh'], ['unggah', 'Unggah'], ['sinyal', 'Sinyal']] as const as [k, n] (k)}<button class:on={metrik === k} aria-pressed={metrik === k} onclick={() => (metrik = k)}>{n}</button>{/each}</div><div class="seg kecil" role="group" aria-label="Urutan"><button class:on={urut === 'lantai'} aria-pressed={urut === 'lantai'} onclick={() => (urut = 'lantai')}>Lantai</button><button class:on={urut === 'nilai'} aria-pressed={urut === 'nilai'} onclick={() => (urut = 'nilai')}>Tertinggi</button></div></div></div>
		<div class="wadah-g"><EChart kolom option={opsiL} label="Nilai per lantai" sorot={sorot ? urutan.indexOf(sorot) : -1} onhover={(i) => (sorot = i >= 0 ? urutan[i] : 0)} onpick={(q) => klik(Number(q.name))} /></div><div class="ket"><span><i style="background: {C.ok}"></i>Di atas batas</span><span><i style="background: {C.cek}"></i>Di bawah batas</span><span><i class="strip"></i>Rata-rata 7 hari sebelumnya, putaran {p}</span></div></section>

	<section class="card tren-k"><div class="kepala-k"><h2>{juduT[tren]}<span>30 hari</span></h2>{#if tren === 'ok'}<div class="ket" style="padding: 0"><span><i style="background: {C.ok}"></i>OK</span><span><i style="background: {C.cek}"></i>Perlu dicek</span><span><i style="background: {C.gagal}"></i>Gagal</span></div>{/if}</div><div class="wadah-g"><EChart kolom option={opsiT} label={juduT[tren]} onpick={(q) => keTgl(H[q.dataIndex].t)} /></div></section>

	<section class="card putar-k"><div class="kepala-k"><h2>Per putaran<span>30 hari</span></h2></div><div class="putar-i">{#each P as x (x.p)}<button class:on={x.p === p} disabled={simIni} onclick={() => { T = null; tuju({ p: x.p }); }}><div class="row-between"><b class="num">{x.p}</b><span class="num">{angka(x.unduh)} <small>Mbps</small></span></div><span class="rel"><i style="width: {((x.unduh ?? 0) / maksP) * 100}%"></i></span><div class="row-between"><small>{angka(x.ok, 1)}% OK</small><small>unggah {angka(x.unggah)}</small></div></button>{/each}</div>{#if lambatP.length === 3 && lambatP[0].unduh! < lambatP[2].unduh! * 0.95}<p class="temuan">Rata-rata unduh terendah di putaran {lambatP[0].p}: {angka(lambatP[0].unduh)} Mbps. Batas {r.batas.unduh} Mbps.</p>{:else if lambatP.length === 3}<p class="temuan">Rata-rata unduh ketiga putaran berselisih kurang dari 5%.</p>{/if}</section>

	<aside class="samping">{#if pilih}<div class="card penuh-k" in:fly={{ x: 24, duration: 220 }}><Lantai hariIni={data.hariIni} tanggal={r.tanggal} putaran={p} lantai={pilih} cell={cells[pilih - 1]} hari={grid.map((k) => k[pilih - 1])} versi={r} onpindah={(l) => (pilih = l)} ontutup={() => (pilih = 0)} onbuka={buka} /></div>
		{:else}
		<div class="card slot-k">{#if kini || simIni}<SlotKartu tanggal={r.tanggal} sim={simIni ? sim : null} />{:else}<div class="row-between"><span class="sk-n">Rekap {tgl(r.tanggal)}</span><span class="sk-n">{semua.length} tes</span></div><div class="rekap3"><div><b>{hitung('ok')}</b>OK</div><div><b>{hitung('cek')}</b>perlu dicek</div><div><b>{hitung('gagal')}</b>gagal</div></div>{/if}</div>
		<div class="card mas-k"><div class="kepala-k"><h2>Perlu dicek atau gagal<span>30 hari, per lantai</span></h2></div>{#each r.masalah as m (m.lantai)}<button class="mas" class:sor={sorot === m.lantai} onclick={() => klik(m.lantai)} onpointerenter={() => (sorot = m.lantai)} onpointerleave={() => (sorot = 0)} aria-label="Buka lantai {m.lantai}"><b class="num">{m.lantai}</b><span><span class="mas-s">{m.sebab}</span><span class="hari14" aria-hidden="true">{#each m.hari as h, i (i)}<i class={['h-ok', 'h-cek', 'h-gagal'][h] ?? ''}></i>{/each}</span></span><span class="mas-a"><em>{m.cek + m.gagal}</em><small>dari {m.tes} tes</small></span></button>{:else}<p class="kosong-t">Tidak ada lantai dengan 2 hasil perlu dicek atau gagal dalam 30 hari.</p>{/each}
			{#if r.gedung.length}<div class="ged">{#each r.gedung.slice(0, 2) as k (k.tanggal + k.putaran)}<button onclick={() => buka(k.tanggal, k.putaran)}>{#if k.jenis === 'internet'}<Gauge size={14} />{:else}<WifiOff size={14} />{/if}<span>{k.jenis === 'internet' ? `${k.n} lantai di bawah batas kecepatan` : 'Tidak ada laporan dari semua lantai'}</span><small>{hariS(k.tanggal)}, {k.putaran}</small></button>{/each}</div>{/if}</div>
		<div class="card akt-k"><div class="kepala-k"><h2>Aktivitas<span>{kini ? 'langsung' : tgl(r.tanggal)}</span></h2></div><div class="akt">{#each r.aktivitas as a, i (kunci(a))}<button class:sor={sorot === a.l} class:lama={a.at < slotMs(r.tanggal, '08:30', 1)} onclick={() => klik(a.l)} onpointerenter={() => (sorot = a.l)} onpointerleave={() => (sorot = 0)}><span class="num">{jam(a.at)}{#if a.at < slotMs(r.tanggal, '08:30', 1)}<small>{i === 0 || r.aktivitas[i - 1].at >= slotMs(r.tanggal, '08:30', 1) ? tgl(a.at) : ''}</small>{/if}</span><i class="t-{a.s}"></i><span><b>Lantai {a.l}</b> {a.jenis === 'tidak' ? 'laporan tidak masuk' : a.jenis === 'susul' ? `catatan menyusul${a.susul ? `, putaran ${a.susul.slice(11)}` : ''}${a.langkah ? `, berhenti di ${a.langkah}` : ''}` : a.langkah ? `tes berhenti di ${a.langkah}` : `${angka(a.u)} Mbps${a.ke > 1 ? ', percobaan ke-2' : ''}`}</span><em>{#if a.g !== null}<span class="lebih">unggah {angka(a.g)}</span>{/if}{#if a.kuat !== null}<span class:lem={!a.kuat}>{a.kuat ? 'Kuat' : 'Lemah'}</span>{/if}</em></button>{:else}<p class="kosong-t">Belum ada laporan hari ini.</p>{/each}</div></div>
		{/if}</aside>
</div>
