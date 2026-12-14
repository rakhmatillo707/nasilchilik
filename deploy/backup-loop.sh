#!/bin/sh
# Ҳар куни Тошкент вақти билан 02:00 да (21:00 UTC) базанинг тўлиқ нусхасини /backups га сақлайди,
# KEEP_DAYS кундан эскиларини ўчиради.
set -o pipefail   # pg_dump хато берса, бўш файл «ok» деб сақланмасин
mkdir -p /backups
TARGET=$(( ${BACKUP_HOUR_UTC:-21} * 3600 ))
while true; do
  h=$(date -u +%H | sed 's/^0//'); m=$(date -u +%M | sed 's/^0//'); s=$(date -u +%S | sed 's/^0//')
  cur=$(( ${h:-0} * 3600 + ${m:-0} * 60 + ${s:-0} ))
  wait=$(( (TARGET - cur + 86400) % 86400 ))
  [ "$wait" -eq 0 ] && wait=86400
  sleep "$wait"
  f="/backups/nasilchilik-$(date +%Y%m%d-%H%M).sql.gz"
  if pg_dump --no-owner | gzip > "$f.tmp"; then
    mv "$f.tmp" "$f"
    echo "backup ok: $f"
  else
    rm -f "$f.tmp"
    echo "backup FAILED" >&2
  fi
  find /backups -name 'nasilchilik-*.sql.gz' -mtime +"${KEEP_DAYS:-14}" -delete
done
