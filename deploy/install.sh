#!/usr/bin/env bash
# Насилчилик — янги Ubuntu серверга биринчи марта ўрнатиш.
# Ишлатиш (лойиҳа папкасида, root сифатида):
#   sudo bash deploy/install.sh nasilchilik.uz
set -euo pipefail

DOMAIN="${1:-}"
cd "$(dirname "$0")/.."

if [ "$(id -u)" -ne 0 ]; then echo "root ёки sudo билан ишга туширинг"; exit 1; fi
if [ -z "$DOMAIN" ] && [ ! -f .env ]; then
  read -rp "Домен номи (масалан nasilchilik.uz): " DOMAIN
fi

echo "==> Тизим янгиланмоқда"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y ca-certificates curl git ufw openssl

if ! command -v docker >/dev/null 2>&1; then
  echo "==> Docker ўрнатилмоқда"
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker

# Кичик серверларда (RAM < 2GB) React build учун swap
if [ "$(free -m | awk '/Mem:/{print $2}')" -lt 2000 ] && ! swapon --show | grep -q .; then
  echo "==> 2GB swap яратилмоқда"
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> Firewall: 22, 80, 443"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw allow 443/udp >/dev/null
ufw --force enable >/dev/null

if [ ! -f .env ]; then
  echo "==> .env яратилмоқда"
  ADMIN_PASS="$(openssl rand -base64 12 | tr -d '/+=' | cut -c1-14)"
  cat > .env <<EOF
DOMAIN=${DOMAIN}
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 48)
ADMIN_USER=admin
ADMIN_PASSWORD=${ADMIN_PASS}
ADMIN_NAME=Администратор
BACKUP_KEEP_DAYS=14
EOF
  chmod 600 .env
  NEW_ADMIN=1
fi
mkdir -p backups

echo "==> Илова йиғилмоқда ва ишга туширилмоқда (бир неча дақиқа)"
docker compose up -d --build

echo "==> Текширилмоқда"
for i in $(seq 1 30); do
  if docker compose exec -T app wget -qO- http://127.0.0.1:4000/api/health >/dev/null 2>&1; then OK=1; break; fi
  sleep 3
done

set -a; . ./.env; set +a
IP="$(curl -fsS https://api.ipify.org || hostname -I | awk '{print $1}')"
echo
echo "=================================================================="
if [ "${OK:-}" = 1 ]; then echo " Илова ишлаяпти ✔"; else echo " ДИҚҚАТ: илова жавоб бермаяпти — 'docker compose logs app' ни кўринг"; fi
echo " Сайт:     https://${DOMAIN}"
echo " DNS:      ${DOMAIN} ва www.${DOMAIN} учун A-ёзув -> ${IP}"
if [ -n "${NEW_ADMIN:-}" ]; then
echo " Логин:    ${ADMIN_USER}"
echo " Парол:    ${ADMIN_PASSWORD}   (киргандан сўнг алмаштиринг!)"
fi
echo " Backup:   $(pwd)/backups (ҳар куни 02:00)"
echo "=================================================================="
