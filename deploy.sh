#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")"
[[ $(git remote get-url origin) == https://github.com/Kameltalbi/Archibat-Trezo.git ]] || { echo 'Unexpected repository'; exit 1; }
target=finbatadmin@189.105.39.197
key=${FINBAT_SSH_KEY:-$HOME/.ssh/hostinger_kvm1}
ssh_opts=(-i "$key" -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=15)
ssh "${ssh_opts[@]}" "$target" 'test "$(hostname)" = srv2215546 && sudo -n true'
id=$(date -u +%Y%m%dT%H%M%SZ)-$(git rev-parse --short=12 HEAD)
destination=/var/www/finbat/releases/$id
ssh "${ssh_opts[@]}" "$target" "sudo install -d -m 755 '$destination'"
# Link-dest is intentionally not used: active application files must never share mutable inodes with a build.
rsync -az --copy-dest=/var/www/finbat/current --rsync-path='sudo rsync' -e "ssh -i '$key' -o IdentitiesOnly=yes -o BatchMode=yes" \
  --exclude=.git --exclude=node_modules --exclude=.next --exclude='.env*' --exclude='*.log' \
  --exclude='*.tsbuildinfo' --exclude=.DS_Store --exclude=/coverage \
  ./ "$target:$destination/"
git diff --binary HEAD > /tmp/finbat-local-changes.patch
rsync -az --rsync-path='sudo rsync' -e "ssh -i '$key' -o IdentitiesOnly=yes -o BatchMode=yes" /tmp/finbat-local-changes.patch "$target:$destination/local-changes.patch"
ssh "${ssh_opts[@]}" "$target" "sudo /usr/local/lib/finbat/remote-deploy.sh '$id'"
