// Bagian WiFi untuk Windows (mini PC lantai). Memakai perintah bawaan Windows: netsh wlan.
// BELUM DIUJI DI WINDOWS. Diuji hanya dengan contoh keluaran netsh (uji-minipc.mjs).
// Profil jaringan harus sudah ada di Windows (dibuat saat bergabung pertama kali), jadi password tidak disentuh di sini.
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
	return {
		nama,
		tersambung: !!ssid,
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
	const o = await netsh(`connect name="${ssid}" interface="${await antarmuka()}"`, 30_000).catch((e) => { throw new Error(String(e.stdout || e.message).trim()); });
	if (!/success|berhasil/i.test(o)) throw new Error(o.trim());
	return 'diminta';
}

export async function putus() {
	await netsh(`disconnect interface="${await antarmuka()}"`);
	for (let t = Date.now(); Date.now() - t < 10_000; await tidur(1000)) if (!(await info()).tersambung) return 'WiFi diputus';
	return 'Perintah putus sudah dikirim, tetapi Windows masih tersambung';
}
