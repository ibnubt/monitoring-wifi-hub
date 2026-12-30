# Program tes WiFi untuk mini PC lantai

Setiap mini PC menjalankan tes sendiri 3 kali sehari di slot lantainya:
1. tersambung ke PLN Net,
2. cek internet,
3. ukur sinyal, ping, unduh, unggah,
4. kirim hasil ke perantara Google Sheet,
5. putus.

Hub mengambil hasilnya dari perantara. Password WiFi tidak disimpan program ini dalam bentuk terbaca. Windows menyimpannya saat Anda bergabung ke PLN Net pertama kali. Untuk password yang berganti tiap bulan, lihat bagian Password bulanan.

## Pasang di mini PC (Windows, cmd)

Satu mini PC sekitar 10 menit. Perintah diketik di **cmd** biasa, bukan administrator.

1. **Sambungkan ke PLN Net** lewat ikon WiFi, isi akun dan password, centang simpan. Kalau Windows bertanya soal sertifikat ("Continue connecting?"), pilih **Connect**. Langkah ini sekali saja.
2. **Pasang Git dan Node.js:**
   ```bat
   winget install -e --id Git.Git
   winget install -e --id OpenJS.NodeJS.LTS
   ```
   Tutup cmd, lalu buka cmd baru.
3. **Ambil program:**
   ```bat
   git clone https://github.com/ibnubt/monitoring-wifi-hub.git C:\wifi-tes
   ```
4. **Nyalakan izin lokasi** (Windows 11 butuh ini untuk membaca nama WiFi dan sinyal): Settings > Privacy & security > Location. Nyalakan **Location services** dan **Let desktop apps access your location**.
5. **Jalankan pemasang:**
   ```bat
   C:\wifi-tes\minipc\pasang.cmd
   ```
   Isi nomor lantai, Web app URL perantara (berakhiran `/exec`), dan token lantai dari Pengaturan Hub. Token boleh dikosongkan dulu kalau Hub belum jalan. Laporannya menunggu di mini PC, lalu terkirim setelah token diisi dengan menjalankan `pasang.cmd` lagi (laporan paling lama 7 hari).

   Lalu isi akun PLN Net dan pola password bulanan (lihat bagian Password bulanan). Pola tampil sebagai bintang saat diketik.

   Pemasang lalu:
   - mengecek profil PLN Net, izin lokasi, dan perantara,
   - mematikan mode tidur,
   - membuat 3 jadwal di Task Scheduler,
   - menguji password bulan ini dari pola (WiFi putus sebentar, lalu tersambung lagi),
   - menawarkan satu tes.

   WiFi terputus di akhir tes, dan itu normal. Tes berikutnya tersambung lagi sendiri.
6. **Biarkan akun Windows tetap login.** Layar boleh terkunci, tetapi jangan sign out. Jadwal tes hanya jalan saat akun ini login. Kalau mini PC restart, login lagi.

Kalau ada langkah yang gagal, kirim hasil dua perintah ini:
```bat
node C:\wifi-tes\minipc\tes.mjs --tanpa-pindah
netsh wlan show interfaces
```

## Urutan lantai

Nomor lantai yang diisi di pemasang menentukan jam tes. Lantai 1 tes paling dulu, lalu lantai 2 lima menit kemudian, dan seterusnya, supaya mini PC tidak tes bersamaan. Kalau mini PC pindah lantai, jalankan `pasang.cmd` lagi dengan nomor baru, dan jadwal lamanya diganti. **Token harus milik lantai yang sama**, karena Hub menentukan lantai dari tokennya.

| Lantai | Pagi | Siang | Sore |
|---|---|---|---|
| 1 | 08:30 | 12:00 | 15:30 |
| 2 | 08:35 | 12:05 | 15:35 |
| 3 | 08:40 | 12:10 | 15:40 |
| 4 | 08:45 | 12:15 | 15:45 |
| 5 | 08:50 | 12:20 | 15:50 |
| 6 | 08:55 | 12:25 | 15:55 |
| 7 | 09:00 | 12:30 | 16:00 |
| 8 | 09:05 | 12:35 | 16:05 |
| 9 | 09:10 | 12:40 | 16:10 |
| 10 | 09:15 | 12:45 | 16:15 |
| 11 | 09:20 | 12:50 | 16:20 |
| 12 | 09:25 | 12:55 | 16:25 |
| 13 | 09:30 | 13:00 | 16:30 |
| 14 | 09:35 | 13:05 | 16:35 |
| 15 | 09:40 | 13:10 | 16:40 |
| 16 | 09:45 | 13:15 | 16:45 |

Setiap slot 5 menit. Kalau percobaan pertama gagal di Connect, Login, atau Tes, mini PC mencoba sekali lagi selama sisa waktu slot masih cukup. Semua tes selesai sebelum menit ke-4,5.

## Password bulanan

Password PLN Net berganti tiap bulan. Pola passwordnya diketik sekali di `pasang.cmd`, dengan kode untuk bagian bulan dan tahun:

| Kode | Diisi | Kode | Diisi |
|---|---|---|---|
| `{Bln}` | Jan, Feb, ... Dec | `{MM}` | 01 ... 12 |
| `{BLN}` | JAN ... DEC | `{YYYY}` | 2027 |
| `{bln}` | jan ... dec | `{YY}` | 27 |

Contoh: kalau password Desember 2026 adalah `Contoh#1226`, polanya `Contoh#{MM}{YY}`.

- Pola disimpan terenkripsi di `sandi.dat` dengan enkripsi Windows (DPAPI). File ini hanya bisa dibuka akun Windows yang sama di PC yang sama, jadi tidak bisa disalin ke mini PC lain. Pola harus diketik di setiap mini PC.
- Windows memakai password yang terakhir berhasil. Password bulan berikutnya baru dicoba setelah password itu ditolak, artinya password akun sudah diganti.
- Satu akun dipakai banyak mini PC, dan tebakan yang salah menambah hitungan salah password di akun. Karena itu password baru dicoba paling banyak sekali sehari per mini PC, dan lantai bergiliran: lantai 1, 4, 7, 10, 13, 16 saat putaran pagi; lantai 2, 5, 8, 11, 14 siang; lantai 3, 6, 9, 12, 15 sore. Akibatnya, setelah password diganti, setiap lantai bisa kehilangan sampai 2 tes sebelum memakai password baru.
- Kalau password diganti di luar pola, setiap mini PC gagal tersambung sampai `pasang.cmd` dijalankan lagi di sana dengan pola baru.

## Pembaruan program otomatis

Mini PC memperbarui programnya sendiri saat tes sore, satu-satunya waktu mini PC punya internet, sebelum WiFi diputus.

- Mini PC mengikuti cabang `rilis`, bukan `main`. Kode baru dinaikkan ke `rilis` setelah lolos uji: `git push origin main:rilis`.
- Lantai 1 memasang versi baru di tes sore pertama setelah versi itu terbit. Lantai lain menunggu sampai sore berikutnya, supaya masalah ketahuan di lantai 1 dulu.
- Setelah diperbarui, program diperiksa. Kalau ada file yang rusak, program kembali ke versi sebelumnya.
- Setiap laporan membawa nomor versi (`versi`), terlihat di kolom isi Sheet perantara.
- `lantai.env`, `sandi.dat`, dan folder `hasil` tidak tersentuh pembaruan.

## Perintah lain

| Untuk | Perintah (cmd) |
|---|---|
| Ganti lantai, token, atau alamat perantara | `C:\wifi-tes\minipc\pasang.cmd` (Enter untuk isian yang tidak berubah) |
| Langsung lantai 2 | `C:\wifi-tes\minipc\pasang.cmd 2` |
| Satu tes sekarang | `node C:\wifi-tes\minipc\tes.mjs` |
| Ukur saja, tanpa pindah dan putus WiFi | `node C:\wifi-tes\minipc\tes.mjs --tanpa-pindah` |
| Tes lengkap di PC yang internetnya hanya lewat WiFi (WiFi disambung lagi di akhir) | `node C:\wifi-tes\minipc\tes.mjs --tetap-tersambung` |
| Ganti pola password atau akun PLN Net | `C:\wifi-tes\minipc\pasang.cmd`, jawab `y` saat ditanya ketik ulang pola |
| Hapus jadwal dan pola password | `C:\wifi-tes\minipc\pasang.cmd hapus` |
| Perbarui program sekarang (biasanya tidak perlu, sudah otomatis) | `cd /d C:\wifi-tes` lalu `git pull origin rilis` |

Catatan tes ada di `C:\wifi-tes\minipc\hasil`:
- `YYYY-MM-DD.jsonl`: satu baris per tes, dengan lama tiap langkah.
- `jalan.log`: keluaran tes yang dijalankan jadwal, termasuk hasil pembaruan program.
- `sandi.json`: bulan password yang terakhir berhasil dan tebakan terakhir. Password tidak ditulis di sini.

Laporan yang belum terkirim karena tidak ada internet menunggu di `antrean.json`, lalu ikut terkirim pada tes berikutnya (paling lama 7 hari).

## Catatan

- Tes kecepatan bawaan mengukur ke speed.cloudflare.com (server Jakarta), tanpa program tambahan dan tanpa lisensi yang harus disetujui. Speedtest by Ookla bisa dipakai dengan `TES_KECEPATAN=ookla` di `lantai.env`, tetapi lisensinya harus disetujui sendiri. Pilih satu sebelum mengumpulkan data, jangan dicampur.
- Satu tes memakai sekitar 100 MB data (unduh 10 detik, unggah 8 detik).
- Bagian Windows sudah diuji di mini PC lantai 1 (Windows 11), kecuali password bulanan (`sandi.ps1`) yang belum pernah dijalankan di Windows. Bagian Mac sudah diuji di PLN Net, Gedung Utama.
- Di Mac, untuk uji coba: `node minipc/tes.mjs`. Setelah tes, laptop dikembalikan ke PLN Net.
- Uji otomatis: `node minipc/uji-minipc.mjs` (macOS).
