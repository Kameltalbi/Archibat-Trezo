#!/usr/bin/env bash
set -Eeuo pipefail
[[ $EUID == 0 && $(hostname) == srv2215546 ]] || exit 1
release=$(realpath -e "${1:?release required}")
[[ $release =~ ^/var/www/finbat/releases/[a-zA-Z0-9._-]+$ ]] || exit 1
[[ -f $release/.compatible && -f $release/.next/BUILD_ID ]] || exit 1
port=$(cat "$release/.finbat-port")
[[ $port == 3101 || $port == 3102 ]] || exit 1
for cache in "$release/.next/cache" "$release/.next/server/route-cache"; do
  [[ ! -L $cache ]] || exit 1
  install -d -m 750 -o finbat -g finbat "$cache"
done
pm() { (cd /var/lib/finbat; runuser -u finbat -- env PM2_HOME=/var/lib/finbat/.pm2 PATH=/usr/local/bin:/usr/bin:/bin "$@"); }
pm env FINBAT_RELEASE="$release" FINBAT_PORT="$port" pm2 start "$release/deploy/native/ecosystem.config.cjs" --update-env
for i in $(seq 1 30); do
  if curl -fsS --max-time 5 "http://127.0.0.1:$port/connexion" -H 'Host: finbat.archibat.info' >/dev/null; then break; fi
  sleep 2
done
curl -fsS --max-time 10 "http://127.0.0.1:$port/api/auth/csrf" -H 'Host: finbat.archibat.info' >/dev/null
old=$(readlink -f /var/www/finbat/current || true)
config=/etc/nginx/finbat-upstream.conf
cp "$config" "$config.previous"
printf 'set $finbat_port %s;\n' "$port" > "$config"
if ! nginx -t; then cp "$config.previous" "$config"; exit 1; fi
systemctl reload nginx
ln -s "$release" /var/www/finbat/current.next
mv -Tf /var/www/finbat/current.next /var/www/finbat/current
# Only this domain is overridden; existing routers and the certificate resolver stay in place.
python3 - <<'PY'
import json, os
path = '/etc/easypanel/traefik/config/finbat-node.yaml'
data = {'http': {'routers': {
 'finbat-node-https': {'rule': 'Host(`finbat.archibat.info`)', 'priority': 100, 'entryPoints': ['https'], 'service': 'finbat-node', 'tls': {'certResolver': 'letsencrypt'}},
 'finbat-node-http': {'rule': 'Host(`finbat.archibat.info`)', 'priority': 100, 'entryPoints': ['http'], 'service': 'finbat-node', 'middlewares': ['redirect-to-https@file']}
}, 'services': {'finbat-node': {'loadBalancer': {'passHostHeader': True, 'servers': [{'url': 'http://172.16.0.1:8088'}]}}}}}
with open(path + '.tmp', 'w') as f: json.dump(data, f)
os.replace(path + '.tmp', path)
PY
healthy=false
for i in $(seq 1 12); do
  if curl -fsS --max-time 10 https://finbat.archibat.info/api/auth/csrf >/dev/null; then healthy=true; break; fi
  sleep 2
done
if [[ $healthy != true ]]; then
  cp "$config.previous" "$config"; nginx -t && systemctl reload nginx
  if [[ -n $old && -f $old/.compatible ]]; then
    ln -s "$old" /var/www/finbat/current.rollback
    mv -Tf /var/www/finbat/current.rollback /var/www/finbat/current
  else
    mv /etc/easypanel/traefik/config/finbat-node.yaml /var/www/finbat/shared/finbat-node.failed
    unlink /var/www/finbat/current
    docker start deploy-app-1 >/dev/null
  fi
  echo 'Public health failed: application routing rolled back; database untouched' >&2
  pm pm2 delete "finbat-$port" || true
  exit 1
fi
if [[ -n $old && $old != "$release" && -f $old/.compatible ]]; then
  ln -sfn "$old" /var/www/finbat/previous
  oldport=$(cat "$old/.finbat-port")
  [[ $oldport == "$port" ]] || pm pm2 delete "finbat-$oldport"
fi
pm pm2 save
date -u +%FT%TZ > "$release/.operational"
echo "Activated $release on 127.0.0.1:$port"
