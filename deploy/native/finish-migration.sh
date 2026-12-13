#!/usr/bin/env bash
# One-time continuation of the already installed and tested migration candidate.
set -Eeuo pipefail
[[ $EUID == 0 && $(hostname) == srv2215546 ]] || exit 1
exec 9>/run/lock/finbat-deploy.lock
flock -n 9
release=/var/www/finbat/releases/20261213T072104Z-f4b0194bb385
database=$(cat /var/www/finbat/shared/database-name)
python3 /usr/local/lib/finbat/database.py validate-target
[[ $database == finbat_production && -d $release/node_modules ]]
backup=$(find /var/www/finbat/shared/backups/deployments -name '*.dump' | sort | tail -1)
[[ -s $backup ]]
sha256sum -c "$backup.sha256"
start=$SECONDS
exec > >(tee -a /var/log/finbat-deploy/final-migration.log) 2>&1
rm -f "$release/.build-verified-final"
chown -R finbatbuild:finbatbuild "$release"
runuser -u finbatbuild -- bash -c 'cd "$1"; npm run db:generate' _ "$release"
systemd-run --wait --pipe --collect --unit=finbat-build-final \
 -p User=finbatbuild -p Group=finbatbuild -p "WorkingDirectory=$release" \
 -p MemoryMax=1400M -p MemorySwapMax=128M -p CPUQuota=70% -p Nice=15 \
 -p NoNewPrivileges=true -p IOSchedulingClass=idle \
 --setenv=DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build \
 --setenv=NODE_OPTIONS=--max-old-space-size=1024 --setenv=NEXT_TELEMETRY_DISABLED=1 \
 /bin/bash -c 'set -eu; npm run build; touch .build-verified-final'
[[ -f $release/.build-verified-final && -s $release/.next/BUILD_ID ]]
# This is the same additive migration already reviewed and tested; no reset, seed or destructive SQL.
[[ $(sha256sum "$release/prisma/sql/20261213_users_permissions.sql" | cut -d' ' -f1) == 764b972a7212f0820038fcd353cf1389cdb6075d299b57cca0a5910c66d10095 ]]
docker exec -i deploy-db-1 psql -X -v ON_ERROR_STOP=1 -U archibat -d "$database" -1 -c "SET lock_timeout='5s';" -f - < "$release/prisma/sql/20261213_users_permissions.sql"
python3 /usr/local/lib/finbat/database.py grants
[[ ! -L $release/.next/cache ]] || unlink "$release/.next/cache"
mkdir -p "$release/.next/cache" "$release/.next/server/route-cache"
chown -R root:finbat "$release"
chmod -R u=rwX,g=rX,o= "$release"
chown -R finbat:finbat "$release/.next/cache" "$release/.next/server/route-cache"
printf '3101\n' > "$release/.finbat-port"
node --version > "$release/.node-version"
touch "$release/.compatible"
/usr/local/lib/finbat/activate.sh "$release"
runuser -u finbat -- node --env-file=/var/www/finbat/shared/runtime.env /usr/local/lib/finbat/smoke.mjs "$release" https://finbat.archibat.info | tee /var/log/finbat-deploy/smoke-final.log
python3 /usr/local/lib/finbat/inventory.py > /var/www/finbat/shared/after-inventory.json
python3 - <<'PY'
import json, pathlib
root = pathlib.Path('/var/www/finbat/shared')
before = json.loads((root / 'before-inventory.json').read_text())
after = json.loads((root / 'after-inventory.json').read_text())
assert all(after.get(table) == values for table,values in before.items()), 'Production counts/totals differ: keep old application available'
print('DATA_INTEGRITY_OK: all previous table counts and numeric totals match')
PY
docker stop deploy-app-1
install -d -m 755 /etc/systemd/system/nginx.service.d
install -m 644 /usr/local/lib/finbat/nginx-systemd.conf /etc/systemd/system/nginx.service.d/finbat.conf
install -m 644 /usr/local/lib/finbat/finbat-health.service /usr/local/lib/finbat/finbat-health.timer /etc/systemd/system/
chmod 755 /usr/local/lib/finbat/health.sh
systemctl daemon-reload
systemctl enable --now finbat-health.timer
systemctl start finbat-health.service
date -u +%FT%TZ > /var/www/finbat/shared/migration-completed
echo "FINAL_DEPLOYMENT_SECONDS=$((SECONDS-start))"
