// Bagian WiFi untuk macOS (uji coba di laptop). Memakai perintah bawaan macOS: networksetup dan system_profiler.
// Password jaringan tidak disentuh di sini. macOS memakai password yang tersimpan saat Anda bergabung pertama kali
// dengan "Remember this information" dicentang.
// Sejak macOS 14 nama jaringan (SSID) disembunyikan dari program biasa, jadi jaringan dikenali dari jenis keamanannya:
// PLN Net = Enterprise (login nama dan password), PLN Access = tanpa password.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const jalankan = async (cmd, args, ms = 20_000) => (await run(cmd, args, { timeout: ms })).stdout;
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
let IF;

/** Nama kartu WiFi, biasanya en0. */
export async function antarmuka() {
	if (IF) return IF;
	const m = (await jalankan('networksetup', ['-listallhardwareports'])).match(/Hardware Port: Wi-Fi\s*\nDevice: (\S+)/);
	if (!m) throw new Error('Kartu WiFi tidak ditemukan');
	return (IF = m[1]);
}

/** Keadaan WiFi sekarang. ssid null kalau disembunyikan macOS. */
export async function info() {
	const d = await antarmuka();
	const o = JSON.parse(await jalankan('system_profiler', ['SPAirPortDataType', '-json'], 30_000));
	const i = o.SPAirPortDataType?.[0]?.spairport_airport_interfaces?.find((x) => x._name === d);
	const c = i?.spairport_current_network_information;
	if (!c || !c.spairport_security_mode) return { tersambung: false };
	const keamanan = String(c.spairport_security_mode).replace('spairport_security_mode_', '');
	const s = /(-\d+) dBm/.exec(c.spairport_signal_noise ?? '');
	return {
		tersambung: true,
		ssid: c._name && c._name !== '<redacted>' ? c._name : null,
		bssid: null,
		keamanan,
		enterprise: /enterprise/.test(keamanan),
		sinyal_dbm: s ? Number(s[1]) : null,
		kanal: c.spairport_network_channel ?? null,
	};
}

/** true kalau keadaan sekarang adalah jaringan yang dites. */
export const cocok = (inf, ssid, perluEnterprise) => inf.tersambung && (inf.ssid ? inf.ssid === ssid : perluEnterprise ? inf.enterprise : true);

/** Masuk ke jaringan yang dites. sudahCocok(info) dipakai untuk mengenali jaringan itu. Hasil: 'otomatis' atau 'diminta'. */
export async function sambung(ssid, sudahCocok) {
	const d = await antarmuka();
	await jalankan('networksetup', ['-setairportpower', d, 'on']);
	// macOS bergabung sendiri ke jaringan tersimpan teratas. Kalau itu sudah jaringan yang dites, jangan disuruh bergabung lagi.
	// Perintah bergabung memutus sambungan yang sudah jalan, lalu login 802.1X perlu 63 detik untuk pulih (terukur 30-12-2026).
	for (const t = Date.now(); Date.now() - t < 15_000; await tidur(1000)) {
		const keamanan = /^\s*Security : (\S+)/m.exec(await jalankan('ipconfig', ['getsummary', d]).catch(() => ''))?.[1];
		if (keamanan === 'NONE') break; // sedang di jaringan lain tanpa password, langsung pindah
		if (keamanan && sudahCocok?.(await info())) return 'otomatis';
	}
	let o;
	try { o = await jalankan('networksetup', ['-setairportnetwork', d, ssid], 60_000); }
	catch (e) { throw new Error(e.killed ? 'macOS tidak menjawab dalam 60 detik. Mungkin sedang menampilkan jendela password.' : String(e.stderr || e.message).trim()); }
	// networksetup menulis pesan gagal di stdout dengan kode keluar 0.
	if (/error|could not|failed|unable/i.test(o)) throw new Error(o.trim());
	return 'diminta';
}

/** Memutus WiFi. Laptop dipakai sehari-hari, jadi WiFi dinyalakan lagi dan Mac dikembalikan ke jaringan yang dites.
 *  Jangan biarkan macOS memilih sendiri: macOS bisa memilih PLN Access, yang perlu login portal, sehingga laptop tanpa internet. */
export async function putus({ ssid, sudahCocok, kembali = true } = {}) {
	const d = await antarmuka();
	await jalankan('networksetup', ['-setairportpower', d, 'off']);
	if (!kembali) return 'WiFi dimatikan';
	await tidur(2000);
	const cara = await sambung(ssid, sudahCocok);
	for (let t = Date.now(); Date.now() - t < 90_000; await tidur(3000)) {
		const i = await info().catch(() => ({ tersambung: false }));
		if (sudahCocok(i)) return `WiFi diputus lalu dinyalakan lagi. Mac kembali ke ${ssid} (${cara === 'otomatis' ? 'bergabung sendiri' : 'atas perintah program'})`;
	}
	throw new Error(`WiFi dinyalakan lagi, tetapi Mac belum kembali ke ${ssid} setelah 90 detik`);
}
