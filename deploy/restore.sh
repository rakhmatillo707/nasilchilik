#!/usr/bin/env bash
# Backup файлидан базани тиклайди (ЖОРИЙ МАЪЛУМОТЛАР ЎЧИРИЛАДИ!).
#   bash deploy/restore.sh backups/nasilchilik-20261211-2100.sql.gz
set -euo pipefail
cd "$(dirname "$0")/.."
FILE="${1:?backup файлини кўрсатинг}"
[ -f "$FILE" ] || { echo "Файл топилмади: $FILE"; exit 1; }

read -rp "Жорий база ўчирилиб, $FILE дан тикланади. Давом этилсинми? (yes/no): " ans
[ "$ans" = "yes" ] || { echo "Бекор қилинди"; exit 0; }

bash deploy/backup-now.sh
docker compose stop app
docker compose exec -T db psql -U nasil -d postgres -c "DROP DATABASE IF EXISTS nasilchilik WITH (FORCE);" -c "CREATE DATABASE nasilchilik OWNER nasil;"
gunzip -c "$FILE" | docker compose exec -T db psql -U nasil -d nasilchilik -q
docker compose start app
echo "Тикланди ✔"
