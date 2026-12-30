# Password PLN Net bulanan. Dipanggil oleh sandi.mjs, nilai masuk lewat environment SANDI_*.
#   SANDI_AKSI=simpan  menanyakan pola (tampil sebagai bintang) lalu menyimpannya terenkripsi di SANDI_BERKAS
#   SANDI_AKSI=pasang  menghitung password bulan SANDI_BULAN dari pola, lalu memasangnya ke profil WiFi SANDI_PROFIL
# Enkripsi memakai DPAPI Windows: sandi.dat hanya bisa dibuka akun Windows yang sama di PC yang sama.
# Password tidak pernah ditulis ke layar, berkas, atau log.
$ErrorActionPreference = 'Stop'
$aksi = $env:SANDI_AKSI
$berkas = $env:SANDI_BERKAS
$bulan = $env:SANDI_BULAN
$namaBulan = 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
$kode = '\{(Bln|BLN|bln|MM|YYYY|YY)\}'

function Gagal([string]$pesan) { [Console]::Error.WriteLine($pesan); exit 1 }

function Isi([string]$pola, [string]$b) {
	$th = $b.Substring(0, 4); $mm = $b.Substring(5, 2); $n = $namaBulan[[int]$mm - 1]
	# String.Replace membedakan huruf besar dan kecil, jadi {Bln}, {BLN}, dan {bln} terpisah.
	return $pola.Replace('{Bln}', $n).Replace('{BLN}', $n.ToUpper()).Replace('{bln}', $n.ToLower()).Replace('{MM}', $mm).Replace('{YYYY}', $th).Replace('{YY}', $th.Substring(2))
}

function Teks([Security.SecureString]$s) {
	$p = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
	try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p) }
}

if ($bulan -notmatch '^\d{4}-(0[1-9]|1[0-2])$') { Gagal "Bulan tidak valid: $bulan" }

if ($aksi -eq 'simpan') {
	Write-Host ''
	Write-Host 'Pola password PLN Net. Tulis bagian yang tetap apa adanya, lalu ganti bagian bulan dan tahun dengan kode:'
	Write-Host '  {Bln} = Jan Feb ... Dec    {BLN} = JAN ... DEC    {bln} = jan ... dec'
	Write-Host '  {MM}  = 01 ... 12          {YYYY} = 2027          {YY} = 27'
	Write-Host '  Contoh: kalau password Desember 2026 adalah Contoh#1226, polanya Contoh#{MM}{YY}'
	Write-Host 'Ketikan tampil sebagai bintang. Pola disimpan terenkripsi, tidak dalam bentuk terbaca.'
	for ($i = 0; $i -lt 3; $i++) {
		Write-Host ''
		$a = Read-Host -AsSecureString 'Pola password'
		$b = Read-Host -AsSecureString 'Ketik ulang pola'
		$pa = Teks $a; $pb = Teks $b
		if ($pa -cne $pb) { Write-Host '  Dua ketikan berbeda. Ulangi.'; continue }
		if ($pa -cnotmatch $kode) { Write-Host '  Pola belum berisi kode bulan atau tahun, misalnya {Bln}{YYYY}. Ulangi.'; continue }
		# Bagian tetap ditampilkan sebagai bintang, kode diisi bulan ini, supaya letak kode bisa dicek.
		$contoh = [regex]::Replace($pa, "$kode|.", [Text.RegularExpressions.MatchEvaluator] { param($m) if ($m.Value.Length -gt 1 -and $m.Value -cmatch "^$kode$") { Isi $m.Value $bulan } else { '*' } })
		Write-Host "  Password bulan ini menurut pola: $contoh"
		if ((Read-Host '  Sudah benar? (y/n)') -ne 'y') { continue }
		$a | ConvertFrom-SecureString | Set-Content -Path $berkas -Encoding ASCII
		Write-Host '  Pola tersimpan di sandi.dat, hanya bisa dibuka akun Windows ini di PC ini.'
		exit 0
	}
	Gagal 'Pola tidak disimpan.'
}

if ($aksi -ne 'pasang') { Gagal "Aksi tidak dikenal: $aksi" }
if (-not (Test-Path $berkas)) { Gagal 'sandi.dat belum ada. Jalankan pasang.cmd.' }
if (-not $env:SANDI_PENGGUNA) { Gagal 'Akun PLN Net belum diisi. Jalankan pasang.cmd.' }
try { $aman = (Get-Content -Path $berkas -Raw).Trim() | ConvertTo-SecureString }
catch { Gagal 'sandi.dat tidak bisa dibuka akun Windows ini. Jalankan pasang.cmd dengan akun yang menjalankan jadwal tes.' }

$pengguna = $env:SANDI_PENGGUNA; $domain = ''
if ($pengguna.Contains('\')) { $domain, $pengguna = $pengguna.Split('\', 2) }
$esc = { param($s) [Security.SecurityElement]::Escape($s) }
$u = & $esc $pengguna; $d = & $esc $domain; $p = & $esc (Isi (Teks $aman) $bulan)

# Bentuk akun untuk PEAP (EAP 25) dengan MSCHAPv2 (EAP 26), sesuai contoh Microsoft untuk WlanSetProfileEapXmlUserData.
$xml = @"
<?xml version="1.0"?>
<EapHostUserCredentials xmlns="http://www.microsoft.com/provisioning/EapHostUserCredentials" xmlns:eapCommon="http://www.microsoft.com/provisioning/EapCommon" xmlns:baseEap="http://www.microsoft.com/provisioning/BaseEapMethodUserCredentials">
<EapMethod><eapCommon:Type>25</eapCommon:Type><eapCommon:AuthorId>0</eapCommon:AuthorId></EapMethod>
<Credentials xmlns:eapUser="http://www.microsoft.com/provisioning/EapUserPropertiesV1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:baseEap="http://www.microsoft.com/provisioning/BaseEapUserPropertiesV1" xmlns:MsPeap="http://www.microsoft.com/provisioning/MsPeapUserPropertiesV1" xmlns:MsChapV2="http://www.microsoft.com/provisioning/MsChapV2UserPropertiesV1">
<baseEap:Eap><baseEap:Type>25</baseEap:Type><MsPeap:EapType><MsPeap:RoutingIdentity>$u</MsPeap:RoutingIdentity>
<baseEap:Eap><baseEap:Type>26</baseEap:Type><MsChapV2:EapType><MsChapV2:Username>$u</MsChapV2:Username><MsChapV2:Password>$p</MsChapV2:Password><MsChapV2:LogonDomain>$d</MsChapV2:LogonDomain></MsChapV2:EapType></baseEap:Eap>
</MsPeap:EapType></baseEap:Eap>
</Credentials>
</EapHostUserCredentials>
"@
$p = $null

Add-Type -Namespace SandiWifi -Name Api -MemberDefinition @'
[DllImport("wlanapi.dll")] public static extern uint WlanOpenHandle(uint clientVersion, IntPtr reserved, out uint negotiatedVersion, out IntPtr handle);
[DllImport("wlanapi.dll")] public static extern uint WlanCloseHandle(IntPtr handle, IntPtr reserved);
[DllImport("wlanapi.dll", CharSet = CharSet.Unicode)] public static extern uint WlanSetProfileEapXmlUserData(IntPtr handle, ref Guid interfaceGuid, string profileName, uint flags, string eapXmlUserData, IntPtr reserved);
'@

[uint32]$versi = 0; $h = [IntPtr]::Zero
$r = [SandiWifi.Api]::WlanOpenHandle(2, [IntPtr]::Zero, [ref]$versi, [ref]$h)
if ($r -ne 0) { Gagal "Layanan WiFi Windows tidak bisa dibuka (kode $r)" }
$g = [Guid]$env:SANDI_GUID
# flags 0 = akun disimpan untuk akun Windows ini saja, sama seperti saat password diisi lewat ikon WiFi.
try { $r = [SandiWifi.Api]::WlanSetProfileEapXmlUserData($h, [ref]$g, $env:SANDI_PROFIL, 0, $xml, [IntPtr]::Zero) }
finally { [void][SandiWifi.Api]::WlanCloseHandle($h, [IntPtr]::Zero); $xml = $null }
if ($r -ne 0) {
	$arti = @{ 5 = 'akses ditolak'; 87 = 'isian ditolak'; 1168 = 'profil tidak ditemukan'; 1206 = 'profil rusak atau bukan PEAP' }[[int]$r]
	Gagal "Windows menolak menyimpan akun ke profil $($env:SANDI_PROFIL) (kode $r$(if ($arti) { ", $arti" }))"
}
Write-Output 'ok'
