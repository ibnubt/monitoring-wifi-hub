// Jadwal tes dan waktu WIB. Jadwal yang sama tersimpan di setiap mini PC, jadi tidak ada pemicu dari luar.
export const PUTARAN = ['08:30', '12:00', '15:30'] as const;
export const N_LANTAI = 16;
export const LANTAI = Array.from({ length: N_LANTAI }, (_, i) => i + 1);
export const MENIT = 60_000, SLOT = 5 * MENIT, HARI = 86_400_000;
/** Laporan ditunggu sampai 5 menit setelah slot selesai. Setelah itu statusnya gagal. */
export const TUNGGU = 5 * MENIT;
export const LANGKAH = ['Connect', 'Login', 'Tes', 'Kirim', 'Logout', 'Disconnect'] as const;
const WIB = 7 * 3_600_000;
export const tglWIB = (ms: number) => new Date(ms + WIB).toISOString().slice(0, 10);
export const jamWIB = (ms: number) => new Date(ms + WIB).toISOString().slice(11, 16);
export const mulaiHari = (tgl: string) => Date.parse(`${tgl}T00:00:00+07:00`);
export const geser = (tgl: string, n: number) => tglWIB(mulaiHari(tgl) + n * HARI + 3_600_000);
/** Slot pertama lantai ini pada putaran itu. */
export const slotMs = (tgl: string, putaran: string, lantai: number) => Date.parse(`${tgl}T${putaran}:00+07:00`) + (lantai - 1) * SLOT;
export const akhirPutaran = (tgl: string, putaran: string) => slotMs(tgl, putaran, N_LANTAI) + SLOT;
/** Slot berikutnya lantai ini: putaran berikut di hari yang sama, atau putaran pertama besok. */
export const berikutMs = (tgl: string, putaran: string, lantai: number) => { const i = PUTARAN.indexOf(putaran as never); return i < 2 ? slotMs(tgl, PUTARAN[i + 1], lantai) : slotMs(geser(tgl, 1), PUTARAN[0], lantai); };
export const validTgl = (s: string | null | undefined): s is string => !!s && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
export const rentang = (dari: string, sampai: string) => { const o: string[] = []; for (let t = dari; t <= sampai && o.length < 400; t = geser(t, 1)) o.push(t); return o; };
