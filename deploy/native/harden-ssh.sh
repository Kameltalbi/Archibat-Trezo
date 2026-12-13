#!/usr/bin/env bash
set -Eeuo pipefail
[[ $EUID == 0 && $(hostname) == srv2215546 && ${SUDO_USER:-} == finbatadmin ]] || { echo 'Run from the verified finbatadmin key connection'; exit 1; }
sudo -u finbatadmin test -s /home/finbatadmin/.ssh/authorized_keys
umask 077
cp -a /etc/ssh/sshd_config /var/www/finbat/shared/sshd_config.before
cat > /etc/ssh/sshd_config.d/00-finbat-key-only.conf <<'EOF'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
EOF
sshd -t
sshd -T | grep -E 'permitrootlogin|passwordauthentication|kbdinteractiveauthentication|pubkeyauthentication'
systemctl reload ssh
echo 'SSH reloaded; existing sessions preserved'
