#!/usr/bin/env bash
set -Eeuo pipefail
[[ $EUID == 0 && $(hostname) == srv2215546 ]] || exit 1
previous=$(readlink -e /var/www/finbat/previous || true)
if [[ -n $previous && -f $previous/.compatible ]]; then
  exec 9>/run/lock/finbat-deploy.lock
  flock -n 9
  exec /usr/local/lib/finbat/activate.sh "$previous"
else
  exec /usr/local/lib/finbat/rollback-docker.sh
fi
