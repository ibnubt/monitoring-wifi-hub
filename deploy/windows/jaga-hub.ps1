# Penjaga Hub. Dijalankan Task Scheduler tiap 5 menit sebagai SYSTEM (cara daftar: lihat README, bagian "Supaya tidak putus").
# 1. Service wifi-hub (dan cloudflared, kalau dipasang) berhenti -> dinyalakan lagi.
# 2. Hub tidak menjawab di /api/sehat (misalnya macet) -> service wifi-hub dinyalakan ulang.
# Setiap tindakan dicatat di jaga-hub.log di folder ini.
param([int]$Port = 3000)
$log = Join-Path $PSScriptRoot 'jaga-hub.log'
function Catat($pesan) {
    if ((Test-Path $log) -and (Get-Item $log).Length -gt 1MB) { Move-Item $log "$log.lama" -Force }
    "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $pesan" | Add-Content -Path $log
}
$baruNyala = $false
foreach ($nama in 'wifi-hub', 'cloudflared') {
    $s = Get-Service -Name $nama -ErrorAction SilentlyContinue
    if (-not $s) { if ($nama -eq 'wifi-hub') { Catat 'Service wifi-hub tidak ditemukan' }; continue }  # cloudflared memang tidak dipasang kalau memakai perantara
    if ($s.Status -ne 'Running') {
        try { Start-Service -Name $nama -ErrorAction Stop; Catat "Service $nama berhenti, dinyalakan lagi"; $baruNyala = $true }
        catch { Catat "Service $nama gagal dinyalakan: $($_.Exception.Message)" }
    }
}
if ($baruNyala) { Start-Sleep -Seconds 30 }
try {
    $r = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/api/sehat" -UseBasicParsing -TimeoutSec 15
    if ($r.StatusCode -ne 200) { throw "kode $($r.StatusCode)" }
} catch {
    Catat "Hub tidak menjawab ($($_.Exception.Message)), service wifi-hub dinyalakan ulang"
    Restart-Service -Name 'wifi-hub' -Force -ErrorAction SilentlyContinue
}
