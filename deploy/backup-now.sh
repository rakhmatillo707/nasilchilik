#!/usr/bin/env bash
# Ҳозироқ базанинг нусхасини backups/ папкасига олади.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p backups
f="backups/nasilchilik-$(date +%Y%m%d-%H%M%S)-manual.sql.gz"
docker compose exec -T db pg_dump -U nasil --no-owner nasilchilik | gzip > "$f"
echo "backup: $f ($(du -h "$f" | cut -f1))"
