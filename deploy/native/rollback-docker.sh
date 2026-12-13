#!/usr/bin/env bash
# Emergency return to the preserved application container; PostgreSQL is never stopped/restored.
set -Eeuo pipefail
[[ $EUID == 0 && $(hostname) == srv2215546 ]] || exit 1
exec 9>/run/lock/finbat-deploy.lock
flock -n 9
docker start deploy-app-1 >/dev/null
ip=$(docker inspect deploy-app-1 --format '{{(index .NetworkSettings.Networks "deploy_internal").IPAddress}}')
healthy=false
for i in $(seq 1 30); do
  if curl -fsS --max-time 5 "http://$ip:3000/connexion" >/dev/null; then healthy=true; break; fi
  sleep 2
done
[[ $healthy == true ]] || { echo 'Old container unhealthy; current routing preserved'; exit 1; }
route=/etc/easypanel/traefik/config/finbat-node.yaml
[[ ! -f $route ]] || mv "$route" /var/www/finbat/shared/finbat-node.rollback
sleep 3
curl -fsS --retry 3 --max-time 15 https://finbat.archibat.info/api/auth/csrf >/dev/null
echo 'Returned to preserved Docker app; recent database data retained'
