#!/usr/bin/env bash
set -Eeuo pipefail
[[ $EUID == 0 && $(hostname) == srv2215546 ]] || exit 1
base=/usr/local/lib/finbat
install -d -m 750 -o finbatbuild -g finbatbuild /var/cache/finbat-build
chmod 755 "$base"/*.sh
chmod 644 "$base"/*.py "$base"/*.cjs
python3 "$base/database.py" setup
umask 077
python3 "$base/inventory.py" > /var/www/finbat/shared/before-inventory.json
umask 027
# Nginx was absent before this installation. Remove its package default listener only.
[[ ! -L /etc/nginx/sites-enabled/default ]] || unlink /etc/nginx/sites-enabled/default
install -m 644 "$base/nginx.conf" /etc/nginx/conf.d/finbat.conf
install -m 644 "$base/proxy.conf" /etc/nginx/finbat-proxy.conf
[[ -e /etc/nginx/finbat-upstream.conf ]] || printf 'set $finbat_port 3101;\n' > /etc/nginx/finbat-upstream.conf
nginx -t
install -d -m 755 /etc/systemd/system/nginx.service.d
install -m 644 "$base/nginx-systemd.conf" /etc/systemd/system/nginx.service.d/finbat.conf
systemctl daemon-reload
systemctl enable --now nginx
install -m 644 "$base/finbat-pm2.service" "$base/finbat-backup.service" "$base/finbat-backup.timer" /etc/systemd/system/
install -m 644 "$base/logrotate.conf" /etc/logrotate.d/finbat
systemctl daemon-reload
if [[ ! -f /var/lib/finbat/.pm2/dump.pm2 ]]; then
  cd /var/lib/finbat
  runuser -u finbat -- env PM2_HOME=/var/lib/finbat/.pm2 PATH=/usr/local/bin:/usr/bin:/bin pm2 save --force
  runuser -u finbat -- env PM2_HOME=/var/lib/finbat/.pm2 PATH=/usr/local/bin:/usr/bin:/bin pm2 kill
fi
systemctl enable --now finbat-pm2
systemctl enable --now finbat-backup.timer
cat > /etc/fail2ban/jail.d/finbat-sshd.local <<'EOF'
[sshd]
enabled = true
backend = systemd
maxretry = 5
findtime = 10m
bantime = 1h
EOF
systemctl enable --now fail2ban
fail2ban-client reload
logrotate --debug /etc/logrotate.d/finbat
echo 'FinBat prerequisites installed; public routing unchanged'
