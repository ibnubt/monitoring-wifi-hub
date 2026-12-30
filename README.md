# Sistem Pemantauan Kualitas Fasilitas WiFi per Lantai dengan Tes Otomatis

Dashboard dan Mini PC Hub. Nama pendek di layar: **Pemantauan WiFi per Lantai**.

Dashboard Mini PC Hub: 16 lantai, 3 putaran tes per hari (08:30, 12:00, 15:30), slot 5 menit per lantai. Dibangun dari `../wireframe/Definisi dan Wireframe - Dashboard WiFi.pptx`.
Tiga halaman: **Ringkasan** (pimpinan), **Per lantai** (Tim GA), **Riwayat** (dan Export CSV). Semuanya mengisi satu layar tanpa digulir (lebar 1180 px ke atas).
Svelte 5, SvelteKit, TypeScript, SQLite bawaan Node, ECharts, GSAP, Threlte + Three.js (gedung 3D), GLSL, Lucide. Gedung punya dua versi: **ringan** (SVG, untuk semua komputer) dan **3D**. Laptop kantor (grafis Intel HD/UHD, 4 thread, memori 4 GB, atau tanpa kartu grafis) otomatis memakai versi ringan. Tombol 2D/3D di pojok gedung menggantinya.

## Menjalankan demo

Klik dua kali `Buka Dashboard.command`, atau `npm install && npm run demo`, lalu buka http://localhost:5182 (hanya dari komputer ini) dan klik **Masuk ke demo**.
Semua angka adalah data contoh. Tombol **Simulasi** memutar satu putaran data contoh di dashboard. Tombol itu tidak mengirim apa pun ke mini PC.

## Arah komunikasi

Hanya mini PC yang mengirim, di dalam slotnya, setelah login portal. Hub tidak bisa mengirim perintah ke mini PC. Ada dua jalur, dipilih lewat `hub.env`:

- **Lewat perantara (dipakai sekarang).** Mini PC mengirim ke perantara Google Apps Script, Hub di kantor mengambil tiap menit. Semua koneksi keluar lewat HTTPS 443, tidak ada yang masuk ke jaringan kantor, tidak butuh perubahan di jaringan. Lihat bagian "Perantara".
- **Langsung ke Hub** (`/api/hasil`). Hanya kalau Hub bisa dijangkau dari internet, misalnya lewat Cloudflare Tunnel yang diizinkan tim IT.

Jadwal dan aturan ulang tersimpan di mini PC:

- Paling banyak 2 percobaan di slot yang sama. Percobaan ke-2 hanya kalau waktunya cukup. Berhenti menit ke-4.30 (usulan, diukur di mini PC asli). Logout selalu dijalankan.
- Gagal dua kali: dites lagi di putaran berikutnya. Kalau masih online, laporan gagal dikirim. Kalau tidak, catatannya menyusul bersama laporan putaran berikutnya.
- Jam mini PC disamakan setiap kali login.

Program mini PC ada di folder [`minipc/`](minipc/README.md), lengkap dengan cara memasangnya di Windows.

## Status

| Status | Kapan muncul |
|---|---|
| OK / Perlu dicek | Laporan masuk. Dibandingkan dengan batas unduh, unggah, dan sinyal |
| Gagal: tes tidak selesai | Laporan masuk, isinya tes tidak selesai |
| Gagal: laporan tidak masuk | 5 menit setelah slot selesai, laporan belum diterima. Catatan yang menyusul melengkapi penyebabnya |
| Menunggu / Menunggu laporan / Sedang tes | Slot belum mulai / slot selesai, laporan ditunggu / slot berjalan |
| Belum dipasang | Lantai ini belum pernah melapor, tidak dihitung |

**Biasanya** = rata-rata 7 hari sebelumnya. **Garis waktu** di Ringkasan memutar ulang satu hari dari data yang tersimpan.

**Kejadian satu gedung** tidak dihitung sebagai masalah lantai: *koneksi internet lambat* (setengah lantai atau lebih lambat pada putaran yang sama, minimal 3) dan *semua lantai tidak melapor*.
**Lantai bermasalah**: minimal 2 kejadian dalam 30 hari, di luar kejadian satu gedung.
Batas awal (50 Mbps, 20 Mbps, -67 dBm) adalah usulan, diubah di Pengaturan. Sinyal tampil Kuat atau Lemah dan mewakili titik mini PC, bukan seluruh lantai. Ping hanya di CSV.

## Menjaga tetap ringan

Tidak ada animasi tak berujung di halaman biasa, loop 3D berhenti saat diam, dan elemen halaman tidak boleh dipindah ke luar halamannya (halaman lama jadi tidak terhapus). Hitungan halaman dipakai bersama oleh semua pembuka, paling lama 2 detik atau sampai data berubah.

## Menghentikan server

Ctrl+C atau `SIGTERM` menutup jadwal, sambungan langsung, dan database, lalu proses keluar (terukur di bawah 0,2 detik). Layar yang terbuka tersambung lagi sendiri setelah server menyala. Semua timer server harus ikut dihentikan di `siapkanBerhenti()` (`sim.ts`). Kalau tidak, proses lama tetap hidup dan menulis ke database yang sama.

## Aturan grafik

Semua grafik memakai `src/lib/components/EChart.svelte`.

- Jangan menyalakan `useDirtyRect`. Bagian grafik hilang setelah hover.
- Sumbu selalu diganti utuh (`replaceMerge`). Batas lama yang tertinggal membuat sumbu terbalik atau batang terpotong.

## Receiver API

Buat token di Pengaturan, pasang di mini PC lantai, lalu kirim:

```bash
curl -X POST https://ALAMAT-HUB/api/hasil \
  -H "Authorization: Bearer TOKEN" -H "Content-Type: application/json" \
  -d '{"tanggal":"2026-11-30","putaran":"08:30","percobaan":1,"waktu":"2026-11-30T08:31:10+07:00",
       "sinyal_dbm":-52,"ping_ms":14.2,"unduh_mbps":96.4,"unggah_mbps":48.1,"ip_lan":"10.20.30.15"}'
```

- Berhasil di percobaan ke-2: `"percobaan":2,"percobaan_awal_gagal_di":"Login"`. Tes tidak selesai: `"gagal_di":"Tes"`, nilai ukur boleh kosong. Catatan yang menyusul: sama, dengan `tanggal` dan `putaran` slot yang gagal (diterima sampai 7 hari).
- Laporan berhasil tidak pernah tertimpa.
- `sinyal_dbm` harus negatif. Nilai 0 ditolak, karena beberapa driver WiFi mengisi 0 saat sinyal tidak terbaca.
- `ip_lan` boleh tidak diisi. Kalau diisi, tampil di Pengaturan sebagai alamat SSH mini PC.
- Setiap kiriman dicatat di tabel `kiriman` selama 90 hari: waktu, lantai, IP pengirim, kode jawaban, pesan.
- Batas: 60 kiriman per jam per lantai, dan 20 token salah per 10 menit per IP. Lewat batas dijawab `429` dengan `Retry-After`. Mini PC menyimpan laporannya di antrean lalu mengirim lagi nanti.

## Database

SQLite bawaan Node (`node:sqlite`), satu file `data/hub.db`, tanpa server database terpisah. Perkiraan 8 MB untuk 3 tahun laporan 16 lantai.
Jangan menyalin `hub.db` langsung saat Hub jalan, karena data terbaru masih ada di file `-wal`. Pakai `npm run cadangkan -- <folder>` (dengan Docker: `docker compose exec cadangan node scripts/cadangkan.mjs`): salinannya utuh walau Hub sedang jalan, dan 30 salinan terakhir disimpan.

## Pasang Hub dengan Docker (Windows + WSL)

Hub jalan di kontainer Docker di dalam Ubuntu WSL. Yang dipasang **Docker Engine** (gratis), bukan Docker Desktop. Docker Desktop wajib berlangganan untuk perusahaan besar dan baru menyala setelah ada yang login.
Perintah `bat` diketik di **cmd** Windows, perintah `bash` di terminal **Ubuntu**.

Perlu Windows 10 (build 19041 ke atas) atau Windows 11, virtualisasi aktif di BIOS, dan **satu akun Windows yang sama** untuk semua langkah, karena Ubuntu WSL terpasang per akun.

1. **Matikan Hub lama** kalau service WinSW sudah dipasang (cmd administrator). Pesan "does not exist" boleh diabaikan:
   ```bat
   cd /d D:\wifi-hub\deploy\windows
   wifi-hub.exe stop
   wifi-hub.exe uninstall
   schtasks /Delete /TN "WiFi Hub - cadangan" /F
   ```
2. **Pasang Ubuntu** (cmd administrator): `wsl --install -d Ubuntu`. Restart kalau diminta. Buka **Ubuntu** dari Start menu, buat username dan password Linux.
3. **Ambil kode dan pasang Docker** (Ubuntu):
   ```bash
   git clone https://github.com/ibnubt/monitoring-wifi-hub.git ~/wifi-hub
   cd ~/wifi-hub
   sudo sh deploy/wsl/pasang-docker.sh
   ```
   Script ini memasang Docker Engine dari repository resmi Docker, menyalakan systemd supaya Docker ikut menyala bersama Ubuntu, mengisi `instanceIdleTimeout=-1` di `.wslconfig` Windows supaya Ubuntu tidak mati sendiri saat jendelanya ditutup, dan menyiapkan `data/`, `cadangan/`, `hub.env`.
4. Di cmd: `wsl --shutdown`. Buka Ubuntu lagi, lalu `docker ps` harus jalan tanpa sudo.
5. **Pindahkan pengaturan dan data dari Hub lama** (Ubuntu). Drive `D:` terlihat sebagai `/mnt/d`:
   ```bash
   cd ~/wifi-hub
   cp /mnt/d/wifi-hub/hub.env hub.env
   cp /mnt/d/wifi-hub/data/hub.db* data/
   ```
   Kalau belum pernah ada Hub, isi `ADMIN_PASSWORD` (minimal 10 karakter) dengan `nano hub.env`. `ORIGIN` tetap `http://localhost:3000`. `HOST` dan `PORT` di dalam kontainer sudah diatur sendiri.
6. **Nyalakan** (Ubuntu). Build pertama beberapa menit karena mengunduh image Node:
   ```bash
   docker compose up -d --build
   docker compose ps
   ```
   Tunggu `wifi-hub` berstatus `healthy` (sekitar 30 detik), lalu buka `http://localhost:3000` di browser Windows. Untuk pemasangan baru, hapus baris `ADMIN_PASSWORD` dari `hub.env` setelah berhasil masuk.
7. **Menyala sendiri setelah restart, plus penjaga tiap 5 menit** (cmd administrator, dari akun Windows yang memasang Ubuntu):
   ```bat
   schtasks /Create /F /TN "WiFi Hub - jaga" /SC MINUTE /MO 5 /RU "%USERDOMAIN%\%USERNAME%" /RP * /TR "C:\Windows\System32\wsl.exe -d Ubuntu --cd ~ -e sh wifi-hub/deploy/wsl/jaga.sh"
   ```
   `/RP *` meminta password Windows akun itu, supaya task tetap jalan walau belum ada yang login. Kalau password Windows diganti, jalankan perintah ini lagi.
   Task ini menyalakan Ubuntu dan Docker kalau mati, menyalakan Hub yang berhenti, dan menyalakan ulang Hub yang tidak menjawab. Catatannya di `~/wifi-hub/jaga.log`.
8. **Uji sekali di PC ini.** Bagian Windows (task tanpa login, Ubuntu tetap menyala) belum pernah diuji di PC Hub:
   - Tutup semua jendela Ubuntu, tunggu 1 menit, lalu di cmd `wsl -l -v`. `Ubuntu` harus `Running`.
   - Restart PC, **jangan login** selama 10 menit. Setelah login, di Ubuntu `docker ps`: kolom STATUS `Up ...` harus lebih lama dari waktu sejak Anda login.

Cadangan dibuat otomatis sekali sehari oleh kontainer `wifi-hub-cadangan` (pertama kali 10 menit setelah menyala), 30 terakhir di `~/wifi-hub/cadangan`. Dari Windows Explorer: `\\wsl.localhost\Ubuntu\home\<username-linux>\wifi-hub\cadangan`. Disk Ubuntu ada di drive C:, jadi sesekali salin cadangan ke disk lain, misalnya `cp ~/wifi-hub/cadangan/hub-*.db /mnt/d/cadangan-wifi-hub/`.

Perintah harian (Ubuntu, di `~/wifi-hub`):

| Untuk | Perintah |
|---|---|
| Status | `docker compose ps` |
| Log Hub | `docker compose logs -f hub` |
| Setelah mengubah `hub.env` | `docker compose restart hub` |
| Memperbarui versi | `git pull` lalu `docker compose up -d --build` (data di `data/` tidak tersentuh) |

Memulihkan dari cadangan:

```bash
cd ~/wifi-hub
docker compose stop hub cadangan
rm -f data/hub.db-wal data/hub.db-shm
cp cadangan/hub-YYYYMMDDHHMM.db data/hub.db
docker compose start hub cadangan
```

Kalau kantor sudah punya langganan Docker Desktop, `compose.yml` yang sama bisa dipakai, tetapi Hub baru menyala setelah ada yang login ke Windows.

## Pasang Hub di Windows tanpa Docker

Jalur lama, sebagai cadangan kalau Docker di WSL bermasalah. Folder Hub boleh di mana saja (contoh di bawah `C:\wifi-hub`, bisa juga `D:\wifi-hub`). Semua perintah di bawah untuk **cmd**. Perintah service dan Task Scheduler dijalankan di cmd **Run as administrator**. Contoh memakai `D:\wifi-hub`, ganti kalau foldernya lain.

Perlu Windows 10/11 64-bit, Node.js LTS terbaru (26; minimal 22.13), installer Windows x64 `.msi` dari nodejs.org dan Git for Windows.

1. Ambil kode dan siapkan:
   ```bat
   git clone <URL-REPO> D:\wifi-hub
   cd /d D:\wifi-hub
   npm ci
   npm run build
   copy hub.env.contoh hub.env
   ```
2. Buka `hub.env`, isi `ADMIN_PASSWORD` (minimal 10 karakter).
3. Coba jalankan: `npm start`, buka `http://localhost:3000` di Hub, masuk dengan akun `ga`. Tekan Ctrl+C untuk berhenti, lalu hapus baris `ADMIN_PASSWORD` dari `hub.env`.
4. Jadikan Windows service supaya jalan sendiri setelah restart. Unduh `WinSW-x64.exe` versi 2.12 (github.com/winsw/winsw/releases), simpan sebagai `deploy\windows\wifi-hub.exe`, lalu di cmd administrator:
   ```bat
   cd /d D:\wifi-hub\deploy\windows
   wifi-hub.exe install
   wifi-hub.exe start
   sc query wifi-hub
   ```
   `STATE` harus `RUNNING`. Log service ada di folder yang sama (`wifi-hub.out.log`, `wifi-hub.err.log`). Lalu ikuti bagian "Supaya tidak putus".
5. Cadangan harian jam 23:00 (cmd administrator). Taruh salinan di disk atau folder lain:
   ```bat
   schtasks /Create /TN "WiFi Hub - cadangan" /SC DAILY /ST 23:00 /RU SYSTEM /RL HIGHEST /TR "\"C:\Program Files\nodejs\node.exe\" D:\wifi-hub\scripts\cadangkan.mjs D:\cadangan-wifi-hub"
   schtasks /Run /TN "WiFi Hub - cadangan"
   ```
   Setelah perintah kedua, harus ada file `hub-....db` di `D:\cadangan-wifi-hub`.

Memperbarui versi. Database di `data\` tidak ikut Git dan tidak tersentuh:

```bat
cd /d D:\wifi-hub
deploy\windows\wifi-hub.exe stop
git pull
npm ci
npm run build
deploy\windows\wifi-hub.exe start
```

## Perantara (Google Apps Script)

Dipakai karena Hub di kantor tidak bisa dijangkau dari internet. Mini PC mengirim ke satu Google Sheet berisi script (`relay/Code.gs`), Hub mengambil laporan baru tiap 60 detik.

- Token tidak disimpan di Sheet, hanya hash SHA-256-nya. Hub yang memeriksa token dan isi laporan, dengan aturan yang sama dengan `/api/hasil`. Penolakan tercatat di Pengaturan.
- Jam terima dicatat oleh perantara, jadi jeda pengambilan tidak membuat laporan dianggap susulan.
- Kalau internet PC Hub putus atau Hub mati, laporan menunggu di Sheet. Laporan yang sudah diambil dan lebih tua dari 8 hari dihapus otomatis.
- Status pengambilan tampil di Pengaturan. Kalau gagal lebih dari 10 menit, layar dashboard memberi pemberitahuan.

Pasang sekali, pakai akun Google tim (bukan akun pribadi):

1. Buat Google Sheet baru, beri nama misalnya `Perantara WiFi Hub`. Buka **Extensions > Apps Script**, hapus isi `Code.gs`, tempel isi [`relay/Code.gs`](relay/Code.gs), lalu simpan.
2. Buat kunci Hub di PC Hub, salin hasilnya. Di Ubuntu: `openssl rand -hex 32`. Tanpa Docker, di cmd:
   ```bat
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```
3. Di Apps Script: **Project Settings** (ikon gerigi) > **Script Properties** > Add script property: `KUNCI_HUB` = kunci tadi. Save.
4. **Deploy > New deployment**, pilih tipe **Web app**. Execute as: **Me**. Who has access: **Anyone**. Klik Deploy, izinkan akses (karena script buatan sendiri, Google memberi peringatan: Advanced > Go to ...). Salin **Web app URL** (`https://script.google.com/macros/s/.../exec`).
5. Di PC Hub, tambahkan ke `hub.env`:
   ```
   RELAY_URL=https://script.google.com/macros/s/.../exec
   RELAY_KUNCI=kunci-tadi
   ```
   Lalu nyalakan ulang Hub. Dengan Docker (Ubuntu, di `~/wifi-hub`): `docker compose restart hub`. Tanpa Docker (cmd administrator): `D:\wifi-hub\deploy\windows\wifi-hub.exe restart`.
6. Buka Pengaturan di dashboard. Harus tertulis "Diambil dari perantara tiap 60 detik. Terakhir ...".
7. Uji jalur mini PC dari komputer mana saja, dengan token salah:
   ```bat
   curl -sL "WEB-APP-URL" -H "Content-Type: application/json" -d "{\"token\":\"uji-token-salah-1234567890\",\"tanggal\":\"2026-12-09\",\"putaran\":\"08:30\"}"
   ```
   Jawabannya `{"ok":true,"id":1}`. Dalam satu menit, Pengaturan menulis "1 kiriman dengan token tidak dikenal". Artinya jalur mini PC, perantara, Hub sudah jalan.

Catatan:
- Mini PC mengirim JSON yang sama dengan Receiver API, ditambah `"token"` di dalam JSON (Apps Script tidak bisa membaca header). Jawaban `{"ok":true,"id":...}` berarti laporan sudah tersimpan di perantara, belum diperiksa Hub.
- Kalau `Code.gs` diubah: **Deploy > Manage deployments > Edit > Version: New version**. Jangan membuat deployment baru, karena alamatnya akan berubah.
- Akun Google Workspace kantor bisa saja dilarang memakai akses "Anyone". Kalau begitu, pakai akun Google tim biasa.
- Uji lengkapnya: `node scripts/uji-relay.mjs` (menjalankan `Code.gs` asli dengan tiruan layanan Google).

## Akses dari luar: Cloudflare Tunnel (butuh izin tim IT)

Jalur ini belum dipakai. Hub hanya mendengar `127.0.0.1`. Mini PC lantai dan pembuka dashboard masuk lewat Cloudflare Tunnel: Hub yang membuka sambungan keluar ke Cloudflare. Tidak perlu IP tetap, port forwarding, atau port terbuka di router. Butuh domain yang DNS-nya dikelola di Cloudflare.

1. Pasang `cloudflared` (file `.msi` dari github.com/cloudflare/cloudflared/releases).
2. Di dashboard Cloudflare Zero Trust, buat tunnel baru (Cloudflared), pilih Windows, lalu jalankan perintah `cloudflared.exe service install <token>` yang diberikan, di cmd administrator.
3. Tambah public hostname, misalnya `wifi-hub.<domain>`, dengan service `http://localhost:3000`.
4. Di `hub.env`: `ORIGIN=https://wifi-hub.<domain>` dan aktifkan `ADDRESS_HEADER=CF-Connecting-IP`. Restart service. Sejak ini dashboard selalu dibuka lewat alamat Cloudflare, juga dari Hub sendiri.
5. Opsional, Cloudflare Access: satu aplikasi untuk `wifi-hub.<domain>` yang hanya mengizinkan email tim, dan satu aplikasi untuk path `/api/hasil` dengan aturan Bypass, supaya mini PC tetap bisa mengirim dengan token.

## Supaya tidak putus

Langkah 1, 2, 5 dan 8 berlaku untuk semua jalur. Langkah lain hanya kalau memakai Cloudflare Tunnel.

`cloudflared` membuka beberapa sambungan ke dua pusat data Cloudflare dan menyambung ulang sendiri. Putus yang lama biasanya karena firewall, PC tidur, service berhenti, atau versi `cloudflared` yang terlalu lama. Pasang semua langkah ini di PC Hub (cmd administrator):

1. **Kabel LAN**, bukan WiFi, untuk PC Hub.
2. **Tidak pernah tidur.** `powercfg /change standby-timeout-ac 0` dan `powercfg /hibernate off`. Di BIOS: Restore on AC power loss = Power On, supaya menyala sendiri setelah listrik padam.
3. **Firewall kantor** mengizinkan koneksi keluar port **7844 TCP dan UDP** ke `region1.v2.argotunnel.com` dan `region2.v2.argotunnel.com`. `cloudflared` memakai QUIC (UDP) dan pindah sendiri ke HTTP/2 (TCP) kalau UDP diblokir. Kalau keduanya tertutup, tunnel tidak bisa tersambung. Cek dengan `cloudflared tunnel diag` (versi 2026.5.2 ke atas).
4. **Service menyala lagi kalau berhenti.** Hub sudah diatur di `wifi-hub.xml`. Untuk cloudflared:
   ```bat
   sc failure cloudflared reset= 86400 actions= restart/10000/restart/10000/restart/60000
   ```
5. **Penjaga tiap 5 menit.** Dengan Docker, ini sudah dipasang di langkah 7 bagian Docker. Tanpa Docker: menyalakan service yang berhenti, dan menyalakan ulang Hub kalau tidak menjawab di `/api/sehat`. Catatannya di `deploy\windows\jaga-hub.log`:
   ```bat
   schtasks /Create /TN "WiFi Hub - jaga" /SC MINUTE /MO 5 /RU SYSTEM /RL HIGHEST /TR "powershell.exe -NoProfile -ExecutionPolicy Bypass -File D:\wifi-hub\deploy\windows\jaga-hub.ps1"
   ```
   Script penjaganya PowerShell, tetapi dijalankan oleh Task Scheduler. Anda cukup memakai cmd.
6. **Email kalau tunnel putus.** Di Cloudflare Zero Trust, menu Notifications, buat notifikasi Tunnel health ke email tim. Status tunnel hanya menunjukkan sambungan `cloudflared` ke Cloudflare. Hub yang macet ditangani penjaga di langkah 5.
7. **Perbarui cloudflared tiap 3 bulan.** Di Windows, `cloudflared` tidak memperbarui dirinya sendiri, dan Cloudflare hanya mendukung versi yang usianya kurang dari setahun dari rilis terbaru. Caranya: `cloudflared update`, lalu `net stop cloudflared` dan `net start cloudflared`.
8. **Windows Update di luar jam tes.** Settings, Windows Update, Advanced options, Active hours manual 07:00 sampai 19:00. Restart terjadi malam hari, dan semua service menyala sendiri sesudahnya.

Kalau tunnel atau internet tetap putus sebentar, laporan tidak hilang. Mini PC menyimpannya di antrean dan mengirim di slot berikutnya, Hub menerima sampai 7 hari, dan dashboard menandainya sebagai susulan.

## Pasang Hub di Linux

Perlu **Node.js 22.13 atau lebih baru** (disarankan LTS terbaru, 26). Node dari `apt` Ubuntu 24.04 terlalu lama, pasang dari NodeSource. Langkahnya sama dengan Windows (`npm ci`, `npm run build`, `hub.env`, `npm start`). Jalankan sebagai service systemd dengan `WorkingDirectory` di folder Hub dan `ExecStart=/usr/bin/node --env-file=hub.env scripts/hub.mjs`.

Dengan Docker: pasang Docker Engine (docs.docker.com/engine/install), lalu langkah 5 dan 6 bagian Docker. Penjaganya lewat cron: `*/5 * * * * sh $HOME/wifi-hub/deploy/wsl/jaga.sh` (`crontab -e`).

Kebutuhan terukur: memori 70-115 MB. Mini PC 4 inti kelas Intel N100 cukup untuk 100 pembuka bersamaan (uji di Linux dengan jatah CPU setara, bukan di mini PC asli).
Akun `ga` dibuat saat pertama dijalankan. Mode ini tanpa demo dan simulasi, database terpisah dari demo (`data/hub.db`).
