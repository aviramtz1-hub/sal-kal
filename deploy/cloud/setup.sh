#!/bin/bash
# Sal-Kal on a cloud server (Ubuntu 22.04/24.04, run as root). Installs or updates in place; carts and prices stay.
# First run: deploy/cloud/oracle-init.sh, which writes /etc/sal-kal/config and clones the repository to
# /srv/sal-kal/src. Afterwards the daily sal-kal-update.timer runs deploy/cloud/update.sh, which pulls and runs this.
#   the app      sal-kal.service, user salkal, `python -m app.local serve` on 127.0.0.1:8080 (local mode: one
#                household, prices only for the stores around its places, refreshed every 6 h)
#   the door     Caddy on 80/443: https with a free certificate, and the household password (a cookie for a year)
#   the address  DuckDNS name, or <ip>.sslip.io
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "run as root (sudo)"; exit 1; }
. /etc/sal-kal/config
SRC=/srv/sal-kal/src
HOME_DIR=/srv/sal-kal/home
export DEBIAN_FRONTEND=noninteractive

if ! [[ "$SAL_PASSWORD" =~ ^[A-Za-z0-9]{12,}$ ]]; then
  echo "SAL_PASSWORD must be 12 or more English letters and digits (in /etc/sal-kal/config)"; exit 1
fi

echo "== packages"
if ! command -v caddy >/dev/null; then   # Caddy's own repository (https://caddyserver.com/docs/install#debian-ubuntu-raspbian)
  apt-get update -q
  apt-get install -y -q debian-keyring debian-archive-keyring apt-transport-https curl gnupg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -q
  apt-get install -y -q caddy
fi

echo "== firewall"   # Oracle's Ubuntu images let in only ssh; the cloud's own list needs 80/443 too (see the guide)
if command -v iptables >/dev/null && ! iptables -C INPUT -p tcp -m multiport --dports 80,443 -j ACCEPT 2>/dev/null; then
  iptables -I INPUT -p tcp -m multiport --dports 80,443 -j ACCEPT
  command -v netfilter-persistent >/dev/null && netfilter-persistent save || true
fi

echo "== address"
IP="$(curl -4 -fsS --max-time 10 https://api.ipify.org || curl -4 -fsS --max-time 10 https://ifconfig.me)"
if [ -n "${DUCKDNS_NAME:-}" ]; then
  DOMAIN="$DUCKDNS_NAME.duckdns.org"
  [ "$(curl -fsS --max-time 15 "https://www.duckdns.org/update?domains=$DUCKDNS_NAME&token=$DUCKDNS_TOKEN&ip=$IP")" = OK ] \
    || echo "!! DuckDNS didn't take the address: check DUCKDNS_NAME and DUCKDNS_TOKEN"
else
  DOMAIN="${IP//./-}.sslip.io"
fi
echo "   https://$DOMAIN"

echo "== app"
id salkal >/dev/null 2>&1 || useradd --system --home-dir /srv/sal-kal --shell /usr/sbin/nologin salkal
install -d -o salkal -g salkal "$HOME_DIR"
systemctl stop sal-kal 2>/dev/null || true
cd /
sudo -u salkal env HOME="$HOME_DIR" SAL_HOME="$HOME_DIR" SAL_KAL_SOURCE="$SRC" SAL_KAL_NO_START=1 \
  bash "$SRC/app/install/install.sh"
if [ ! -f /srv/sal-kal/.browser-deps ]; then   # the libraries the downloader's Chromium needs (few chains use it)
  PLAYWRIGHT_BROWSERS_PATH="$HOME_DIR/browsers" "$HOME_DIR/venv/bin/python" -m playwright install-deps chromium \
    && touch /srv/sal-kal/.browser-deps || echo "!! Chromium libraries didn't install: a few chains may be missing"
fi
umask 077
{ [ -n "${ANTHROPIC_API_KEY:-}" ] && echo "ANTHROPIC_API_KEY=$ANTHROPIC_API_KEY"; true; } > "$HOME_DIR/sal-kal.env"
chown salkal:salkal "$HOME_DIR/sal-kal.env"
umask 022

cat > /etc/systemd/system/sal-kal.service <<EOF
[Unit]
Description=Sal-Kal price comparison
After=network-online.target
Wants=network-online.target

[Service]
User=salkal
Group=salkal
WorkingDirectory=$HOME_DIR/app
Environment=SAL_HOME=$HOME_DIR HOME=$HOME_DIR SAL_PUBLIC_URL=https://$DOMAIN
ExecStart=$HOME_DIR/venv/bin/python -m app.local serve
Restart=always
RestartSec=10
Nice=5
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=strict
ProtectHome=yes
ReadWritePaths=$HOME_DIR
MemoryMax=6G

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/sal-kal-update.service <<EOF
[Unit]
Description=Sal-Kal: take the newest version from GitHub
After=network-online.target

[Service]
Type=oneshot
ExecStart=/bin/bash $SRC/deploy/cloud/update.sh
EOF
cat > /etc/systemd/system/sal-kal-update.timer <<EOF
[Unit]
Description=Sal-Kal: daily update

[Timer]
OnCalendar=*-*-* 03:40 Asia/Jerusalem
RandomizedDelaySec=20m
Persistent=true

[Install]
WantedBy=timers.target
EOF

echo "== door"
PASS="$SAL_PASSWORD" DOMAIN="$DOMAIN" python3 - "$SRC/deploy/cloud/Caddyfile" > /etc/caddy/Caddyfile <<'PY'
import os, sys
print(open(sys.argv[1]).read().replace("{SAL_DOMAIN}", os.environ["DOMAIN"]).replace("{SAL_PASSWORD}", os.environ["PASS"]), end="")
PY
chmod 0640 /etc/caddy/Caddyfile; chgrp caddy /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null

systemctl daemon-reload
systemctl enable --now sal-kal.service sal-kal-update.timer
systemctl enable caddy
systemctl reload-or-restart caddy
echo "== ready: https://$DOMAIN  (first visit: the setup page; the first prices take about half an hour)"
