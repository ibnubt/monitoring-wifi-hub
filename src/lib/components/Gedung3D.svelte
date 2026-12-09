<script lang="ts">
	// Gedung 16 lantai (Threlte + Three.js). Kaca, gelombang WiFi, dan lantai dasar digambar dengan GLSL.
	import { getContext, onMount } from 'svelte';
	import { T, useTask, useThrelte } from '@threlte/core';
	import { gsap } from 'gsap';
	import { AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, Color, DoubleSide, EdgesGeometry, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Raycaster, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, Vector2, Vector3, type WebGLRenderer } from 'three';
	import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
	import type { Cell, State } from '#lib/types.js';
	let { cells, pilih, sorot, pulsa, putar, atur, onpilih, onsorot, onlambat }: { cells: Cell[]; pilih: number; sorot: number; pulsa: { id: number; l: number } | null; putar: boolean; atur: number; onpilih: (l: number) => void; onsorot: (l: number, x: number, y: number) => void; onlambat: () => void } = $props();
	const ctx = useThrelte(), { size, canvas } = ctx, renderer = ctx.renderer as WebGLRenderer, jadwal = getContext<{ resetFrameInvalidation: () => void } | undefined>('threlte-scheduler-context');
	const W = 4.4, D = 3.1, P = 0.46, TENGAH = new Vector3(0.35, 15 * P * 0.5 - 0.22, 0);
	const WARNA: Record<State, [string, number]> = { ok: ['#1fa9ee', 0.9], cek: ['#ffd800', 0.96], gagal: ['#ee2a30', 0.96], jalan: ['#ffffff', 0.95], lapor: ['#8fc6de', 0.6], tunggu: ['#5f9fbd', 0.34], nihil: ['#4d7f96', 0.14] };
	const akar = new Group(), waktu = { value: 0 }, sinar = new Raycaster(), titik = new Vector2();
	const VERT = 'varying vec3 vN; varying vec3 vO; varying vec3 vV; varying vec3 vP; void main(){ vP=position; vO=normal; vN=normalize(normalMatrix*normal); vec4 m=modelViewMatrix*vec4(position,1.); vV=normalize(-m.xyz); gl_Position=projectionMatrix*m; }';
	const KACA = `uniform vec3 uW; uniform float uT,uAktif,uSorot,uRedup,uIsi; varying vec3 vN; varying vec3 vO; varying vec3 vV; varying vec3 vP;
		void main(){ float f=pow(1.-abs(dot(vN,vV)),1.5); float q=abs(vO.z)>.5?vP.x:vP.z; float sisi=abs(vO.x)>.5?.78:1.; if(abs(vO.y)>.5) sisi=1.12;
		float kusen=abs(vO.y)>.5?0.:smoothstep(.44,.5,abs(fract(q*2.3)-.5)); float pindai=smoothstep(.16,0.,abs(fract(q*.2-uT*.45)-.5))*uAktif;
		vec3 w=uW*(.62+.38*f)*sisi+kusen*.13+pindai*.45+uSorot*.24; gl_FragColor=vec4(w,clamp(uIsi+f*.12+uSorot*.1,0.,1.)*(1.-uRedup*.74));
		#include <colorspace_fragment>
		}`;
	const OMBAK = 'uniform float uT,uKuat; varying vec3 vP; void main(){ float d=length(vP.xy*vec2(1.,1.22)); float r=fract(d*.34-uT*.5); float a=smoothstep(0.,.07,r)*smoothstep(.36,.07,r)*smoothstep(5.4,1.4,d)*uKuat; gl_FragColor=vec4(.62,.88,1.,a*.62); }';
	const DASAR = 'uniform float uT; varying vec3 vP; void main(){ float d=length(vP.xy); vec2 g=abs(fract(vP.xy*.8)-.5); float l=smoothstep(.47,.5,max(g.x,g.y)); float c=smoothstep(.05,0.,abs(fract(d*.16-uT*.05)-.5)-.005); gl_FragColor=vec4(.55,.85,1.,(l*.2+c*.12)*smoothstep(6.4,.8,d)); }';
	const shader = (fragmentShader: string, uniforms: Record<string, { value: unknown }>, tambah = {}) => new ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: { uT: waktu, ...uniforms }, transparent: true, depthWrite: false, ...tambah });
	function tulisan(t: string, px = 64, tebal = 700) {
		const c = document.createElement('canvas'), x = c.getContext('2d')!; x.font = `${tebal} ${px}px "Manrope Variable", Arial`; c.width = Math.ceil(x.measureText(t).width) + 16; c.height = px * 1.35; const y = c.getContext('2d')!; y.font = x.font = `${tebal} ${px}px "Manrope Variable", Arial`; y.fillStyle = '#fff'; y.textBaseline = 'middle'; y.fillText(t, 8, c.height / 2);
		const m = new CanvasTexture(c); m.colorSpace = SRGBColorSpace; const s = new Sprite(new SpriteMaterial({ map: m, transparent: true, depthTest: false })); s.scale.set((c.width / c.height) * 0.42, 0.42, 1); return s;
	}
	// ── Lantai
	const kotak = new BoxGeometry(W * 0.975, P - 0.1, D * 0.975), pelat = new BoxGeometry(W, 0.055, D), tepi = new EdgesGeometry(pelat);
	const lantai = Array.from({ length: 16 }, (_, i) => {
		const g = new Group(), u = { uW: { value: new Color(WARNA.tunggu[0]) }, uAktif: { value: 0 }, uSorot: { value: 0 }, uRedup: { value: 0 }, uIsi: { value: 0.3 } };
		const kaca = new Mesh(kotak, shader(KACA, u)); kaca.userData.l = i + 1; kaca.renderOrder = 2; kaca.position.y = 0.2;
		const lempeng = new Mesh(pelat, new MeshBasicMaterial({ color: '#bfe6fb', transparent: true, opacity: 0.5, depthWrite: false })); lempeng.renderOrder = 1; const garis = new LineSegments(tepi, new LineBasicMaterial({ color: '#e9f8ff', transparent: true, opacity: 0.5 }));
		const no = tulisan(String(i + 1)); no.position.set(-W / 2 - 0.5, 0.2, D / 2); no.renderOrder = 5;
		g.add(lempeng, garis, kaca, no); g.position.y = i * P; akar.add(g);
		return { g, u, kaca, no, lempeng, garis };
	});
	// ── Jalur laporan satu arah: lantai → Mini PC Hub
	const XJ = W / 2 + 0.75, jalur: number[] = []; for (let i = 0; i < 16; i++) jalur.push(W / 2, i * P + 0.2, 0, XJ, i * P + 0.2, 0); jalur.push(XJ, 15 * P + 0.2, 0, XJ, -0.1, 0);
	const gj = new BufferGeometry(); gj.setAttribute('position', new Float32BufferAttribute(jalur, 3)); akar.add(new LineSegments(gj, new LineBasicMaterial({ color: '#9ddcff', transparent: true, opacity: 0.32 })));
	const hub = new Mesh(new BoxGeometry(0.72, 0.34, 0.72), new MeshBasicMaterial({ color: '#d6effc' })); hub.position.set(XJ, -0.14, 0); hub.add(new LineSegments(new EdgesGeometry(hub.geometry), new LineBasicMaterial({ color: '#0a5f86' }))); const namaHub = tulisan('Hub', 60); namaHub.position.set(XJ, -0.62, 0.3); namaHub.renderOrder = 6; akar.add(hub, namaHub);
	const ombak = new Mesh(new PlaneGeometry(11, 9), shader(OMBAK, { uKuat: { value: 0 } }, { blending: AdditiveBlending, side: DoubleSide })); ombak.rotation.x = -Math.PI / 2; ombak.renderOrder = 4; akar.add(ombak);
	const dasar = new Mesh(new PlaneGeometry(13, 13), shader(DASAR, {}, { side: DoubleSide })); dasar.rotation.x = -Math.PI / 2; dasar.position.y = -0.32; akar.add(dasar);
	const bola = Array.from({ length: 10 }, () => { const m = new Mesh(new SphereGeometry(0.1, 12, 12), new MeshBasicMaterial({ color: '#ffe600' })); m.visible = false; m.renderOrder = 6; akar.add(m); return m; });

	// ── Kamera
	const kamera = new PerspectiveCamera(30, 1, 0.1, 100), ARAH = new Vector3(0.6, 0.3, 0.74).normalize();
	let kontrol: OrbitControls | undefined, sampai = 0, digeser = false, bangun = true, lalu = 0, buang = false;
	// Loop gambar hanya hidup selama ada yang bergerak. Saat diam tidak ada satu frame pun yang digambar.
	const putaranGambar = (t: number) => { if (document.hidden) return; ctx.scheduler.run(t); jadwal?.resetFrameInvalidation(); };
	function bangunkan() { if (bangun || buang) return; bangun = true; lalu = 0; renderer.setAnimationLoop(putaranGambar); }
	function tidur() { if (!bangun) return; bangun = false; renderer.setAnimationLoop(null); }
	const invalidate = () => { ctx.invalidate(); bangunkan(); };
	const hidup = (ms = 900) => { sampai = Math.max(sampai, performance.now() + ms); bangunkan(); };
	function jarak() { const a = size.current.width / Math.max(1, size.current.height), t = Math.tan((kamera.fov * Math.PI) / 360); return Math.max(4.85 / t, 4.0 / (t * a)) * 1.02; }
	function pasang(halus = false) {
		const p = TENGAH.clone().addScaledVector(ARAH, jarak()); digeser = false;
		if (!halus) { kamera.position.copy(p); kontrol?.target.copy(TENGAH); kontrol?.update(); invalidate(); return; }
		hidup(1100); gsap.to(kamera.position, { x: p.x, y: p.y, z: p.z, duration: 0.9, ease: 'power2.inOut' }); if (kontrol) gsap.to(kontrol.target, { x: TENGAH.x, y: TENGAH.y, z: TENGAH.z, duration: 0.9 });
	}
	onMount(() => {
		const el = canvas; let x0 = 0, y0 = 0;
		kontrol = new OrbitControls(kamera, el); Object.assign(kontrol, { enablePan: false, enableDamping: true, dampingFactor: 0.09, minPolarAngle: 0.7, maxPolarAngle: 1.5, rotateSpeed: 0.7, minDistance: 8, maxDistance: 40 });
		if (matchMedia('(pointer: coarse)').matches) { kontrol.enableRotate = kontrol.enableZoom = false; el.style.touchAction = 'pan-y'; }
		kontrol.addEventListener('start', () => { digeser = true; hidup(600); }); kontrol.addEventListener('change', () => hidup(350));
		const kena = (e: PointerEvent) => { const r = el.getBoundingClientRect(); titik.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); sinar.setFromCamera(titik, kamera); return (sinar.intersectObjects(lantai.map((f) => f.kaca), false)[0]?.object.userData.l as number) ?? 0; };
		let tertunda = 0, ev: PointerEvent; const gerak = (e: PointerEvent) => { if (e.buttons) return; ev = e; if (!tertunda) tertunda = requestAnimationFrame(() => { tertunda = 0; const l = kena(ev); el.style.cursor = l ? 'pointer' : 'grab'; onsorot(l, ev.clientX, ev.clientY); }); };
		const keluar = () => { cancelAnimationFrame(tertunda); tertunda = 0; onsorot(0, 0, 0); }, turun = (e: PointerEvent) => { x0 = e.clientX; y0 = e.clientY; }, naik = (e: PointerEvent) => { if (Math.hypot(e.clientX - x0, e.clientY - y0) < 5) { const l = kena(e); if (l) onpilih(l); } };
		el.addEventListener('pointermove', gerak); el.addEventListener('pointerleave', keluar); el.addEventListener('pointerdown', turun); el.addEventListener('pointerup', naik);
		const lepas = size.subscribe(() => { if (!digeser) pasang(); else invalidate(); });
		document.fonts?.ready.then(() => { lantai.forEach((f, i) => { const n = tulisan(String(i + 1)); f.no.material.map?.dispose(); f.no.material.map = n.material.map; f.no.scale.copy(n.scale); }); invalidate(); });
		// Muncul: lantai naik satu per satu.
		if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { hidup(1900); lantai.forEach((f, i) => gsap.from(f.g.position, { y: i * P - 2.2, duration: 0.7, delay: i * 0.035, ease: 'back.out(1.3)' })); }
		return () => { buang = true; tidur(); cancelAnimationFrame(tertunda); el.removeEventListener('pointermove', gerak); el.removeEventListener('pointerleave', keluar); el.removeEventListener('pointerdown', turun); el.removeEventListener('pointerup', naik); lepas(); kontrol?.dispose(); gsap.killTweensOf([kamera.position, ...lantai.map((f) => f.g.position)]); akar.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); for (const x of [m.material].flat()) x?.dispose(); }); try { if (!renderer.getContext().isContextLost()) renderer.forceContextLoss(); } catch { /* sudah dilepas */ } };
	});

	// ── Status, sorotan, pilihan
	let lama: string[] = [], terbangS = $state(false);
	$effect(() => {
		cells.forEach((c, i) => { const f = lantai[i]; if (!f || lama[i] === c.state) return; lama[i] = c.state; const [w, isi] = WARNA[c.state], k = new Color(w); gsap.to(f.u.uW.value, { r: k.r, g: k.g, b: k.b, duration: 0.45 }); gsap.to(f.u.uIsi, { value: isi, duration: 0.45 }); gsap.to(f.u.uAktif, { value: c.state === 'jalan' ? 1 : 0, duration: 0.3 }); hidup(); });
		const a = cells.findIndex((c) => c.state === 'jalan'); terbangS = a >= 0; const u = (ombak.material as ShaderMaterial).uniforms.uKuat; if (a >= 0) gsap.to(ombak.position, { y: a * P + 0.2, duration: u.value ? 0.35 : 0 }); gsap.to(u, { value: a >= 0 ? 1 : 0, duration: 0.4 }); hidup(a >= 0 ? 1600 : 700);
	});
	const sasaran = lantai.map((_, i) => ({ sorot: 0, redup: 0, x: 0, y: i * P, z: 0, garis: 0.5 }));
	$effect(() => { const s = sorot, p = pilih; sasaran.forEach((t, i) => { const l = i + 1; t.sorot = s === l || p === l ? 1 : 0; t.redup = p && p !== l && s !== l ? 1 : 0; t.garis = p && p !== l ? 0.14 : 0.5; t.x = p === l ? 0.55 : s === l ? 0.14 : 0; t.z = p === l ? 0.5 : 0; t.y = i * P + (p && l > p ? 0.22 : 0) - (p && l < p ? 0.14 : 0); lantai[i].no.material.opacity = p && p !== l ? 0.5 : 1; }); hidup(650); });
	let masuk = true; setTimeout(() => (masuk = false), 1500);
	function gerakkan(dt: number) { const k = 1 - Math.exp(-dt * 11); lantai.forEach((f, i) => { const t = sasaran[i], u = f.u; u.uSorot.value += (t.sorot - u.uSorot.value) * k; u.uRedup.value += (t.redup - u.uRedup.value) * k; const m = f.lempeng.material as MeshBasicMaterial, n = f.garis.material as LineBasicMaterial; m.opacity += (t.garis - m.opacity) * k; n.opacity = m.opacity; const g = f.g.position; g.x += (t.x - g.x) * k; g.z += (t.z - g.z) * k; if (!masuk) g.y += (t.y - g.y) * k; }); }
	let idLama = -1;
	$effect(() => {
		if (!pulsa || pulsa.id === idLama) return; idLama = pulsa.id; const m = bola.find((b) => !b.visible); if (!m) return;
		const y = (pulsa.l - 1) * P + 0.2; m.position.set(W / 2, y, 0); m.visible = true; hidup(2200);
		gsap.timeline({ onComplete: () => { m.visible = false; hidup(200); } }).to(m.position, { x: XJ, duration: 0.3, ease: 'power1.in' }).to(m.position, { y: -0.1, duration: 0.35 + y * 0.11, ease: 'power1.inOut' }).fromTo(hub.scale, { x: 1.45, y: 1.45, z: 1.45 }, { x: 1, y: 1, z: 1, duration: 0.4 });
	});
	$effect(() => { void atur; if (atur) pasang(true); });
	$effect(() => { if (kontrol) { kontrol.autoRotate = putar; kontrol.autoRotateSpeed = 1.1; if (putar) hidup(); } });
	// Paling banyak 30 gambar per detik. Gelombang WiFi menyala sebentar tiap 5 detik, tidak terus-menerus.
	let akum = 0, ukur: number[] = [];
	$effect(() => { if (!terbangS) return; const i = setInterval(() => { if (!document.hidden) hidup(1600); }, 5000); return () => clearInterval(i); });
	useTask((dt) => {
		const n = performance.now(); akum += dt;
		const perlu = putar || n < sampai || bola.some((b) => b.visible);
		if (!perlu) { if (bangun && n > sampai + 60) tidur(); return; }
		if (akum < 0.03) return;
		const d = Math.min(akum, 0.1); akum = 0; kontrol?.update(d); gerakkan(d); waktu.value += d; ctx.invalidate();
		// Komputer yang lambat menggambar ketahuan dari jarak antar frame: turunkan ketajaman, lalu pindah ke versi ringan.
		if (lalu && n - lalu < 1000) { ukur.push(n - lalu); if (ukur.length >= 45) { const med = [...ukur].sort((x, y) => x - y)[22]; ukur = []; if (med > 60) { if (ctx.dpr.current > 1) ctx.dpr.set(1); else onlambat(); } } } else ukur = [];
		lalu = n;
	}, { autoInvalidate: false });
</script>
<T is={kamera} makeDefault />
<T is={akar} />
