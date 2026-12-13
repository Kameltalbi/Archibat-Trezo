#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
[[ $EUID == 0 && $(hostname) == srv2215546 ]] || exit 1
root=/var/www/finbat/shared/backups
database=$(cat /var/www/finbat/shared/database-name)
[[ $database =~ ^[A-Za-z0-9_]+$ ]] || exit 1
python3 /usr/local/lib/finbat/database.py validate-target
mkdir -p "$root"/{deployments,daily,weekly,monthly}
exec 8>/run/lock/finbat-backup.lock
flock -w 120 8
[[ $(df -Pm "$root" | awk 'NR==2 {print $4}') -ge 512 ]] || { echo 'Insufficient backup disk space' >&2; exit 1; }
stamp=$(date -u +%Y%m%dT%H%M%SZ)
file="$root/deployments/$stamp.dump"
trap 'rm -f "${file}.partial"' EXIT
docker exec deploy-db-1 pg_dump -U archibat -d "$database" -Fc > "$file.partial"
docker exec -i deploy-db-1 pg_restore --list < "$file.partial" >/dev/null
mv "$file.partial" "$file"
sha256sum "$file" > "$file.sha256"
sha256sum -c "$file.sha256"
# Keep one immutable copy per calendar week and month.
for bucket in "daily:$(date -u +%Y-%m-%d)" "weekly:$(date -u +%G-W%V)" "monthly:$(date -u +%Y-%m)"; do
  directory=${bucket%%:*}; period=${bucket#*:}
  if [[ ! -e "$root/$directory/$period.dump" ]]; then
    cp -p "$file" "$root/$directory/$period.dump"
    sha256sum "$root/$directory/$period.dump" > "$root/$directory/$period.dump.sha256"
  fi
done
for bucket in deployments:10 daily:7 weekly:4 monthly:3; do
  directory=${bucket%%:*}; count=${bucket#*:}
  mapfile -t expired < <(find "$root/$directory" -maxdepth 1 -type f -name '*.dump' -printf '%f\n' | sort -r | tail -n "+$((count+1))")
  for name in "${expired[@]}"; do rm -f -- "$root/$directory/$name" "$root/$directory/$name.sha256"; done
done
echo "Backup verified: $file"
