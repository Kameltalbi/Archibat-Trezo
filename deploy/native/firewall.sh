#!/usr/bin/env bash
set -Eeuo pipefail
[[ $EUID == 0 && $(hostname) == srv2215546 && ${SUDO_USER:-} == finbatadmin ]] || exit 1
# All existing public application ports are preserved. This host has one Swarm node.
[[ $(docker node ls -q | wc -l) -eq 1 ]] || { echo 'Review multi-node Swarm access first'; exit 1; }
umask 077
tar -czf /var/www/finbat/shared/ufw.before.tar.gz /etc/ufw
ufw allow 22/tcp comment 'SSH keys'
ufw allow 80/tcp comment 'Existing Traefik HTTP'
ufw allow 443/tcp comment 'Existing Traefik HTTPS'
ufw allow 3000/tcp comment 'Existing Easypanel access preserved'
for interface in /sys/class/net/docker* /sys/class/net/br*; do
  [[ -d $interface ]] || continue
  ufw allow in on "${interface##*/}" comment 'Preserve existing private Docker traffic'
done
ufw default deny incoming
ufw default allow outgoing
ufw --force enable
ufw status verbose
