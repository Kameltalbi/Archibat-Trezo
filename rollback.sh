#!/usr/bin/env bash
set -Eeuo pipefail
target=finbatadmin@189.105.39.197
key=${FINBAT_SSH_KEY:-$HOME/.ssh/hostinger_kvm1}
if [[ ${1:-} == --docker ]]; then
  ssh -i "$key" -o IdentitiesOnly=yes -o BatchMode=yes "$target" 'sudo /usr/local/lib/finbat/rollback-docker.sh'
else
  ssh -i "$key" -o IdentitiesOnly=yes -o BatchMode=yes "$target" 'sudo /usr/local/lib/finbat/rollback-release.sh'
fi
