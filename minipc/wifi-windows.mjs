// Bagian WiFi untuk Windows (mini PC lantai). Memakai perintah bawaan Windows: netsh wlan.
// Diuji di mini PC lantai 1 (Windows 11, Intel AX211) dan dengan contoh keluaran netsh (uji-minipc.mjs).
// Profil jaringan harus sudah ada di Windows (dibuat saat bergabung pertama kali). Password bulanan diurus sandi.mjs.
// Label netsh mengikuti bahasa Windows. Yang dibaca: SSID, BSSID, Rssi (Windows 11), atau Signal/Sinyal dalam persen.
import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const sh = promisify(exec);
const netsh = async (perintah, ms = 20_000) => {
	const o = (await sh(`netsh wlan ${perintah}`, { timeout: ms, windowsHide: true })).stdout;
	// Windows 11 24H2: netsh wlan butuh izin lokasi. Tanpa itu SSID dan sinyal tidak terbaca.
	if (/location permission|izin lokasi/i.test(o)) throw new Error('Windows meminta izin lokasi untuk membaca WiFi. Nyalakan Settings > Privacy & security > Location: Location services dan Let desktop apps access your location.');
	return o;
};
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
let IF;

/** Membaca keluaran "netsh wlan show interfaces". Diekspor untuk pengujian. */
export function bacaInterfaces(o) {
	const f = (re) => o.match(re)?.[1]?.trim() ?? null;
	const nama = f(/^\s*(?:Name|Nama)\s*:\s*(.+)$/im);
	const ssid = f(/^\s*SSID\s*:\s*(.+)$/m);
	const rssi = f(/^\s*Rssi\s*:\s*(-?\d+)/im), persen = f(/^\s*(?:Signal|Sinyal)\s*:\s*(\d+)\s*%/im);
	// Saat masih login 802.1X, SSID sudah tampil tetapi belum tersambung. Label keadaan mengikuti bahasa Windows.
	const keadaan = f(/^\s*(?:State|Status|Keadaan)\s*:\s*(.+)$/im) ?? '';
	return {
		nama,
		guid: f(/^\s*GUID\s*:\s*([0-9a-f]{8}-[0-9a-f-]{27})/im),
		keadaan,
		tersambung: !!ssid && !/disconnect|authenticat|associat|discover|terputus|mengautentikasi|menghubungkan/i.test(keadaan),
		ssid,
		bssid: f(/^\s*(?:AP )?BSSID\s*:\s*([0-9a-f:]{17})/im),
		keamanan: f(/^\s*(?:Authentication|Autentikasi)\s*:\s*(.+)$/im),
		enterprise: /enterprise/i.test(f(/^\s*(?:Authentication|Autentikasi)\s*:\s*(.+)$/im) ?? ''),
		// Rssi sudah dBm. Kalau hanya ada persen, Windows memetakan -100 dBm = 0% dan -50 dBm = 100%.
		sinyal_dbm: rssi ? Number(rssi) : persen ? Math.round(Number(persen) / 2 - 100) : null,
		kanal: f(/^\s*(?:Channel|Kanal)\s*:\s*(\d+)/im),
	};
}

export async function antarmuka() {
	if (IF) return IF;
	const n = bacaInterfaces(await netsh('show interfaces')).nama;
	if (!n) throw new Error('Kartu WiFi tidak ditemukan');
	return (IF = n);
}

export async function info() { const i = bacaInterfaces(await netsh('show interfaces')); IF ??= i.nama; return i; }

export const cocok = (inf, ssid) => inf.tersambung && inf.ssid === ssid;

export async function sambung(ssid, sudahCocok) {
	if (sudahCocok?.(await info())) return 'otomatis';
	if (/["\r\n]/.test(ssid)) throw new Error('Nama SSID tidak valid');
	const kartu = await antarmuka();
	let galat = '';
	for (let i = 0; i < 3; i++) {
		try {
			const o = await netsh(`connect name="${ssid}" interface="${kartu}"`, 30_000);
			if (/success|berhasil/i.test(o)) return 'diminta';
			galat = o.trim();
		} catch (e) { galat = String(e.stdout || e.message).trim(); }
		// Windows hanya menyambung ke jaringan yang ada di hasil pindai terakhir ("not available to connect").
		// Memutus sambungan membuat Windows memindai ulang. Diuji di mini PC lantai 1, 30-12-2026.
		await netsh(`disconnect interface="${kartu}"`).catch(() => {});
		await tidur(5000);
	}
	throw new Error(`${galat} (sudah dicoba 3 kali)`);
}

/** Memutus WiFi. kembali = sambungkan lagi sesudahnya (--tetap-tersambung, untuk mencoba di PC yang internetnya hanya lewat WiFi). */
export async function putus({ ssid, sudahCocok, kembali = false } = {}) {
	await netsh(`disconnect interface="${await antarmuka()}"`);
	let terputus = false;
	for (let t = Date.now(); Date.now() - t < 10_000; await tidur(1000)) if (!(await info()).tersambung) { terputus = true; break; }
	if (!kembali) return terputus ? 'WiFi diputus' : 'Perintah putus sudah dikirim, tetapi Windows masih tersambung';
	if (!terputus) throw new Error('WiFi tidak terputus dalam 10 detik');
	await sambung(ssid);
	for (let t = Date.now(); Date.now() - t < 60_000; await tidur(2000)) if (sudahCocok(await info())) return `WiFi diputus, lalu disambung lagi ke ${ssid} oleh program`;
	throw new Error(`WiFi diputus, tetapi belum tersambung lagi ke ${ssid} setelah 60 detik. Sambungkan lewat ikon WiFi.`);
}
