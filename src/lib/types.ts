export interface User { id: number; username: string; nama: string }
/** ok, cek, gagal = hasil akhir · jalan = slot berlangsung · lapor = slot selesai, laporan masih ditunggu · tunggu = belum waktunya · nihil = mini PC belum dipasang */
export type State = 'ok' | 'cek' | 'gagal' | 'jalan' | 'lapor' | 'tunggu' | 'nihil';
export interface Batas { unduh: number; unggah: number; sinyal: number }
export interface Hasil {
	tanggal: string; putaran: string; lantai: number; waktu: number; diterima: number; percobaan: number; awal: string | null;
	sinyal: number | null; ping: number | null; unduh: number | null; unggah: number | null; gagal_di: string | null;
}
/** jenis: 'tes' = laporan masuk tetapi tes tidak selesai, 'lapor' = laporan tidak masuk sesuai jadwal */
export interface Cell { lantai: number; putaran: string; slot: number; berikut: number; state: State; jenis: '' | 'tes' | 'lapor'; alasan: string; h: Hasil | null; susulan: boolean; lemah: boolean; lambat: boolean }
export interface SimState { aktif: boolean; tanggal: string; putaran: string; lantai: number; langkah: number; gagal: boolean; percobaan: 1 | 2; jam: number }
export interface Kabar { tipe: 'data' | 'sim'; text?: string; baik?: boolean; sim?: SimState }
