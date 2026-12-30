@echo off
rem Pemasang mini PC lantai. Klik dua kali. Dari cmd juga bisa: pasang.cmd 2 untuk lantai 2, pasang.cmd hapus untuk menghapus jadwal.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum terpasang. Jalankan dulu di cmd:
  echo   winget install -e --id OpenJS.NodeJS.LTS
  echo Lalu tutup cmd, buka cmd baru, dan jalankan pasang.cmd lagi.
  pause
  exit /b 1
)
node pasang.mjs %*
pause
