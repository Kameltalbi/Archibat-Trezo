#!/usr/bin/env bash
set -Eeuo pipefail
[[ $EUID == 0 && $(hostname) == srv2215546 ]] || exit 1
available=$(df -Pm /var/www/finbat | awk 'NR==2 {print $4}')
usage=$(df -P /var/www/finbat | awk 'NR==2 {gsub(/%/,"",$5); print $5}')
[[ $available -ge 2048 && $usage -lt 90 ]] || { logger -p daemon.err -t finbat 'Low disk space: deployment/backups need attention'; exit 1; }
systemctl is-active --quiet nginx finbat-pm2
[[ $(docker inspect deploy-db-1 --format '{{.State.Running}}') == true ]]
find /var/www/finbat/shared/backups/deployments -maxdepth 1 -name '*.dump' -mmin -1800 -print -quit | grep -q . || { logger -p daemon.err -t finbat 'No recent PostgreSQL backup'; exit 1; }
curl -fsS --max-time 15 https://finbat.archibat.info/api/auth/csrf >/dev/null
