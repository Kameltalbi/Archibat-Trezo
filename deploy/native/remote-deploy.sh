#!/usr/bin/env bash
set -Eeuo pipefail
umask 027
[[ $EUID == 0 && $(hostname) == srv2215546 ]] || exit 1
id=${1:?release id required}
[[ $id =~ ^[0-9]{8}T[0-9]{6}Z-[a-f0-9]{7,40}$ ]] || exit 1
exec 9>/run/lock/finbat-deploy.lock
flock -n 9 || { echo 'Another deployment is running'; exit 1; }
start=$SECONDS
database=$(cat /var/www/finbat/shared/database-name)
[[ $database =~ ^[A-Za-z0-9_]+$ ]] || exit 1
python3 /usr/local/lib/finbat/database.py validate-target
release=/var/www/finbat/releases/$id
[[ -d $release && ! -f $release/.operational ]] || exit 1
install -d -m 750 /var/log/finbat-deploy
exec > >(tee -a "/var/log/finbat-deploy/deploy-$id.log") 2>&1
[[ $(df -Pm /var/www/finbat | awk 'NR==2 {print $4}') -ge 3072 ]] || { echo 'At least 3 GiB free disk required'; exit 1; }
[[ $(awk '/MemAvailable:/ {print $2}' /proc/meminfo) -ge 786432 ]] || { echo 'At least 768 MiB available RAM required'; exit 1; }
/usr/local/lib/finbat/backup.sh
backup=$(find /var/www/finbat/shared/backups/deployments -name '*.dump' | sort | tail -1)
check=finbat_check_$(date -u +%Y%m%d%H%M%S)
cleanup() {
  # This is always the isolated restore database; never production.
  if [[ ${check:-} == finbat_check_* ]]; then
    docker exec deploy-db-1 dropdb -U archibat --if-exists "$check" || true
    docker exec deploy-db-1 psql -X -U archibat -d "$database" -c "DROP ROLE IF EXISTS $check" || true
  fi
  [[ ! -f $release/.test.env ]] || rm -f "$release/.test.env"
  echo "Deployment duration: $((SECONDS-start)) seconds"
}
trap cleanup EXIT
docker exec deploy-db-1 createdb -U archibat "$check"
docker exec -i deploy-db-1 pg_restore -U archibat -d "$check" --exit-on-error < "$backup"
# Only the additive SQL reviewed for this migration is automatically permitted.
expected=764b972a7212f0820038fcd353cf1389cdb6075d299b57cca0a5910c66d10095
expected_receipts=b10fdbe1f7989fc767335b74cbf12d50c7675576088b013689927354739a3f2f
[[ $(sha256sum "$release/prisma/sql/20261213_users_permissions.sql" | cut -d' ' -f1) == "$expected" ]] || { echo 'Unreviewed SQL: deployment stopped'; exit 1; }
[[ $(sha256sum "$release/prisma/sql/20261213_expected_receipts.sql" | cut -d' ' -f1) == "$expected_receipts" ]] || { echo 'Unreviewed SQL: deployment stopped'; exit 1; }
[[ $(find "$release/prisma/sql" -type f | wc -l) -eq 2 && ! -d $release/prisma/migrations ]] || { echo 'New migrations require compatibility review'; exit 1; }
docker exec -i deploy-db-1 psql -X -v ON_ERROR_STOP=1 -U archibat -d "$check" -1 < "$release/prisma/sql/20261213_users_permissions.sql"
docker exec -i deploy-db-1 psql -X -v ON_ERROR_STOP=1 -U archibat -d "$check" -1 < "$release/prisma/sql/20261213_expected_receipts.sql"
python3 /usr/local/lib/finbat/database.py test-env "$check" "$release/.test.env"
previous=$(readlink -f /var/www/finbat/current || true)
chown -R finbatbuild:finbatbuild "$release"
chown root:finbatbuild "$release/.test.env"; chmod 640 "$release/.test.env"
fingerprint=$(sha256sum "$release/package-lock.json" | cut -d' ' -f1)
if [[ -d $release/node_modules && -f $release/.dependencies-lock && -f $release/.node-version ]] && [[ $(cat "$release/.dependencies-lock") == "$fingerprint" && $(cat "$release/.node-version") == "$(node --version)" ]]; then
  echo 'Reusing dependencies from this interrupted preparation'
elif [[ -n $previous && -d $previous/node_modules ]] && cmp -s "$release/package-lock.json" "$previous/package-lock.json" && [[ $(cat "$previous/.node-version") == "$(node --version)" ]]; then
  cp -a --reflink=auto "$previous/node_modules" "$release/node_modules"
  chown -R finbatbuild:finbatbuild "$release/node_modules"
  echo 'Reused compatible dependencies'
else
  runuser -u finbatbuild -- bash -c 'cd "$1"; npm ci --no-audit --no-fund' _ "$release"
fi
printf '%s\n' "$fingerprint" > "$release/.dependencies-lock"
node --version > "$release/.node-version"
mkdir -p "$release/.next"
[[ ! -L $release/.next/cache ]] || unlink "$release/.next/cache"
ln -s /var/cache/finbat-build "$release/.next/cache"
chown -h finbatbuild:finbatbuild "$release/.next/cache"
chown finbatbuild:finbatbuild "$release/.next"
rm -f "$release/.build-verified"
systemd-run --wait --pipe --collect --unit="finbat-build-$id" \
  -p User=finbatbuild -p Group=finbatbuild -p "WorkingDirectory=$release" \
  -p MemoryMax=1400M -p MemorySwapMax=128M -p CPUQuota=70% -p Nice=15 \
  -p NoNewPrivileges=true -p IOSchedulingClass=idle \
  /usr/local/bin/node --env-file="$release/.test.env" /usr/local/lib/finbat/build.mjs
[[ -f $release/.next/BUILD_ID && $(cat "$release/.build-verified") == "/$check" ]] || { echo 'Build did not finish validation'; exit 1; }
# Schema drift must be empty on the restored/migrated database before touching production.
runuser -u finbatbuild -- bash -c 'cd "$1"; exec node --env-file=.test.env node_modules/prisma/build/index.js migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code' _ "$release"
docker exec -i deploy-db-1 psql -X -v ON_ERROR_STOP=1 -U archibat -d "$database" -1 -c "SET lock_timeout='5s';" -f - < "$release/prisma/sql/20261213_users_permissions.sql"
docker exec -i deploy-db-1 psql -X -v ON_ERROR_STOP=1 -U archibat -d "$database" -1 -c "SET lock_timeout='5s';" -f - < "$release/prisma/sql/20261213_expected_receipts.sql"
python3 /usr/local/lib/finbat/database.py grants
rm -f "$release/.test.env"
unlink "$release/.next/cache"
mkdir "$release/.next/cache"
mkdir -p "$release/.next/server/route-cache"
chown -R root:finbat "$release"
chmod -R u=rwX,g=rX,o= "$release"
chown -R finbat:finbat "$release/.next/cache" "$release/.next/server/route-cache"
chmod 750 "$release/.next/cache" "$release/.next/server/route-cache"
port=3101
if [[ -n $previous && $(cat "$previous/.finbat-port") == 3101 ]]; then port=3102; fi
printf '%s\n' "$port" > "$release/.finbat-port"
node --version > "$release/.node-version"
touch "$release/.compatible"
/usr/local/lib/finbat/activate.sh "$release"
echo 'Application activated; no database restore performed'
# Keep current, previous, and one additional operational version. Never remove failed releases automatically.
mapfile -t versions < <(find /var/www/finbat/releases -mindepth 2 -maxdepth 2 -name .operational -printf '%h\n' | sort -r)
kept=0
for version in "${versions[@]}"; do
  [[ $version == "$(readlink -f /var/www/finbat/current)" || $version == "$(readlink -f /var/www/finbat/previous 2>/dev/null || true)" ]] && continue
  kept=$((kept+1))
  [[ $kept -le 1 ]] || rm -rf -- "$version"
done
