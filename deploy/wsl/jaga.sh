#!/bin/sh
# Penjaga Hub Docker di WSL. Task Scheduler Windows memanggilnya tiap 5 menit:
#   C:\Windows\System32\wsl.exe -d Ubuntu --cd ~ -e sh wifi-hub/deploy/wsl/jaga.sh
# Panggilan wsl.exe itu sudah menyalakan Ubuntu, systemd, dan Docker kalau sedang mati,
# misalnya setelah PC restart dan belum ada yang login.
# Hub yang berhenti dinyalakan. Hub yang macet (status unhealthy) dinyalakan ulang. Catatan di jaga.log.
cd "$(dirname "$0")/../.." || exit 1
LOG=jaga.log
catat() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*" >> "$LOG"; }
if [ -f "$LOG" ] && [ "$(wc -c < "$LOG")" -gt 1048576 ]; then mv "$LOG" "$LOG.1"; fi

# Docker bisa belum siap beberapa detik setelah Ubuntu menyala.
i=0
until docker info > /dev/null 2>&1; do
	i=$((i + 1))
	if [ "$i" -ge 45 ]; then catat "Docker tidak menjawab setelah 90 detik"; exit 1; fi
	sleep 2
done

status=$(docker inspect -f '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{end}}' wifi-hub 2> /dev/null)
case "$status" in
	"running healthy" | "running starting") ;;
	"running unhealthy")
		catat "Hub tidak menjawab /api/sehat, dinyalakan ulang"
		docker restart wifi-hub >> "$LOG" 2>&1 ;;
	*)
		catat "Hub tidak jalan (${status:-belum ada}), dinyalakan"
		docker compose up -d >> "$LOG" 2>&1 ;;
esac
