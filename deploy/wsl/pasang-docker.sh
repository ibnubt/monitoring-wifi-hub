#!/bin/sh
# Memasang Docker Engine di Ubuntu WSL dan menyiapkan folder Hub. Jalankan sekali dari folder Hub:
#   sudo sh deploy/wsl/pasang-docker.sh
# Pemasangan Docker mengikuti docs.docker.com/engine/install/ubuntu (repository apt resmi Docker).
# Docker Engine gratis. Docker Desktop tidak dipakai.
set -eu
[ "$(id -u)" = 0 ] || { echo "Jalankan dengan sudo: sudo sh deploy/wsl/pasang-docker.sh"; exit 1; }
PENGGUNA=${SUDO_USER:-}
[ -n "$PENGGUNA" ] && [ "$PENGGUNA" != root ] || { echo "Jalankan dari akun Ubuntu biasa dengan sudo, bukan sebagai root."; exit 1; }
cd "$(dirname "$0")/../.."

if ! command -v docker > /dev/null; then
	apt-get update
	apt-get install -y ca-certificates curl
	install -m 0755 -d /etc/apt/keyrings
	curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
	chmod a+r /etc/apt/keyrings/docker.asc
	cat > /etc/apt/sources.list.d/docker.sources << EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF
	apt-get update
	apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
usermod -aG docker "$PENGGUNA"
systemctl enable docker.service containerd.service > /dev/null 2>&1 || true

# systemd menyalakan Docker setiap kali Ubuntu menyala.
if grep -q '^systemd *= *true' /etc/wsl.conf 2> /dev/null; then
	:
elif grep -q '^\[boot\]' /etc/wsl.conf 2> /dev/null; then
	sed -i '/^systemd *=/d; /^\[boot\]/a systemd=true' /etc/wsl.conf
else
	printf '[boot]\nsystemd=true\n' >> /etc/wsl.conf
fi

# Ubuntu tidak boleh mati sendiri saat menganggur (bawaan WSL: 15 detik setelah jendela terakhir ditutup).
# Pengaturan ini ada di file .wslconfig milik akun Windows.
# cmd.exe dipanggil dengan path lengkap karena sudo tidak membawa PATH Windows.
WINPROFIL=$(cd /mnt/c 2> /dev/null && /mnt/c/Windows/System32/cmd.exe /c 'echo %USERPROFILE%' 2> /dev/null | tr -d '\r' | tail -n 1 || true)
if [ -n "$WINPROFIL" ] && WSLCONFIG="$(wslpath "$WINPROFIL")/.wslconfig"; then
	if grep -qi '^instanceIdleTimeout' "$WSLCONFIG" 2> /dev/null; then
		sed -i 's/^instanceIdleTimeout.*/instanceIdleTimeout=-1/I' "$WSLCONFIG"
	elif grep -qi '^\[general\]' "$WSLCONFIG" 2> /dev/null; then
		sed -i '/^\[general\]/Ia instanceIdleTimeout=-1' "$WSLCONFIG"
	else
		printf '\r\n[general]\r\ninstanceIdleTimeout=-1\r\n' >> "$WSLCONFIG"
	fi
	echo "Diatur: $WINPROFIL\\.wslconfig berisi instanceIdleTimeout=-1"
else
	echo "PERHATIAN: .wslconfig belum diatur. Isi manual, lihat README bagian Docker."
fi

# Folder data dan cadangan ditulis oleh kontainer (pengguna node, uid 1000).
install -d -o 1000 -g 1000 data cadangan
[ -f hub.env ] || install -m 644 -o "$PENGGUNA" -g "$PENGGUNA" hub.env.contoh hub.env

echo
docker --version
docker compose version
echo
echo "Selesai. Lanjutkan di cmd Windows:  wsl --shutdown"
echo "Lalu buka Ubuntu lagi dan lanjutkan langkah berikutnya di README."
