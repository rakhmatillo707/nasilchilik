#!/usr/bin/env bash
# GitHub'даги охирги версияни серверга олиб, қайта ишга туширади.
#   bash deploy/update.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo "==> Янгиланишдан олдин backup"
bash deploy/backup-now.sh || echo "backup олинмади (давом этилмоқда)"

echo "==> git pull"
git pull --ff-only

echo "==> Қайта йиғиш"
docker compose up -d --build
docker image prune -f >/dev/null

for i in $(seq 1 30); do
  if docker compose exec -T app wget -qO- http://127.0.0.1:4000/api/health >/dev/null 2>&1; then
    echo "==> Тайёр ✔ ($(git log -1 --format='%h %s'))"
    exit 0
  fi
  sleep 3
done
echo "ДИҚҚАТ: илова жавоб бермаяпти — docker compose logs app"
exit 1
