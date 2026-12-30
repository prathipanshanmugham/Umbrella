#!/bin/bash
# Umbrella Fashion ERP on this server, beside the websites that run here already.
#
#   bash /opt/umbrella-erp/server/install.sh            install, or repair (safe to run again)
#   bash /opt/umbrella-erp/server/install.sh --undo     switch it off again; the records stay
#
# It touches only its own things: one system user, /opt/umbrella-erp, /var/lib/umbrella-erp, /etc/umbrella-erp.env,
# one service, one nginx file and one certificate. The other websites are never changed.
set -euo pipefail
DOMAIN=${DOMAIN:-erp.umbrellafashioncompany.com}
SITES=${SITES:-https://www.umbrellafashioncompany.com,https://umbrellafashioncompany.com}
NAME=umbrella-erp APP=/opt/umbrella-erp DATA=/var/lib/umbrella-erp ENVF=/etc/umbrella-erp.env WEB=/var/www/umbrella-erp
UNIT=/etc/systemd/system/$NAME.service CMD=/usr/local/bin/$NAME LIVE=/etc/letsencrypt/live/$DOMAIN
if [ -d /etc/nginx/sites-available ]; then CONF=/etc/nginx/sites-available/$NAME LINK=/etc/nginx/sites-enabled/$NAME; else CONF=/etc/nginx/conf.d/$NAME.conf LINK=; fi

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
ok() { printf '  \033[32mok\033[0m  %s\n' "$*"; }
die() { printf '\n\033[31mStopped:\033[0m %b\n\n' "$*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || die "please run this as root."

undo() {
  say "Switching the ERP off"
  systemctl disable --now $NAME >/dev/null 2>&1 || true
  rm -f "$UNIT" "$CMD" ${LINK:+"$LINK"}; [ -n "$LINK" ] || rm -f "$CONF"
  systemctl daemon-reload || true
  if nginx -t >/dev/null 2>&1; then systemctl reload nginx; fi
  ok "The ERP is off. Your records are still in $DATA."
  echo "     To bring it back: bash $APP/server/install.sh"
  exit 0
}
[ "${1:-}" != "--undo" ] || undo

# ------------------------------------------------------------------ 1. what is needed
say "1. Looking at this server"
command -v systemctl >/dev/null || die "this server has no systemd."
command -v python3 >/dev/null || die "python3 is missing. Run: apt-get install -y python3"
python3 -c 'import sys, sqlite3, ssl, hashlib; hashlib.scrypt; sys.exit(sys.version_info < (3, 8))' || die "python3 is older than 3.8."
command -v nginx >/dev/null || die "nginx is missing. Run: apt-get install -y nginx"
command -v certbot >/dev/null || die "certbot is missing. Run: apt-get install -y certbot"
[ -f "$APP/server/server.py" ] || die "the ERP must be in $APP.\n  git clone -b erp https://github.com/prathipanshanmugham/Umbrella.git $APP"
nginx -t >/dev/null 2>&1 || die "nginx on this server has a mistake in its settings already, before the ERP. Look at: nginx -t"
ERP_DATA=/tmp python3 -B "$APP/server/server.py" check >/dev/null || die "the files in $APP are not complete. Delete the folder and clone it again."
ok "python $(python3 -c 'import platform; print(platform.python_version())'), nginx, certbot, files complete"

# ------------------------------------------------------------------ 2. the ERP itself
say "2. Starting the ERP"
id $NAME >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin --user-group $NAME
install -d -m 750 -o $NAME -g $NAME "$DATA"
PORT=$(sed -n 's/^ERP_PORT=//p' "$ENVF" 2>/dev/null || true)
if [ -z "$PORT" ]; then
  PORT=$(python3 -c "
import socket
for p in range(8790, 8830):
    s = socket.socket()
    try: s.bind(('127.0.0.1', p)); print(p); break
    except OSError: pass
    finally: s.close()")
  [ -n "$PORT" ] || die "no free port between 8790 and 8830."
fi
if [ ! -f "$ENVF" ]; then
  cat > "$ENVF" <<EOF
# Umbrella Fashion ERP. After a change: systemctl restart $NAME
ERP_PORT=$PORT
ERP_DATA=$DATA
ERP_ORIGIN=https://$DOMAIN
# websites whose contact form may send questions into the help desk
ERP_SITES=$SITES
# new videos are refused when less than this is free on the disk, because other websites live here too
ERP_MIN_FREE_GB=4
EOF
fi
chown root:$NAME "$ENVF"; chmod 640 "$ENVF"
cat > "$UNIT" <<EOF
[Unit]
Description=Umbrella Fashion ERP
After=network.target

[Service]
User=$NAME
Group=$NAME
EnvironmentFile=$ENVF
Environment=PYTHONUNBUFFERED=1
ExecStart=/usr/bin/env python3 -B $APP/server/server.py serve
WorkingDirectory=$DATA
Restart=always
RestartSec=2
TimeoutStopSec=20
UMask=0077
MemoryMax=900M
NoNewPrivileges=yes
ProtectSystem=strict
ReadWritePaths=$DATA
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
CapabilityBoundingSet=

[Install]
WantedBy=multi-user.target
EOF
install -m 755 "$APP/server/umbrella-erp" "$CMD"
systemctl daemon-reload
systemctl enable $NAME >/dev/null 2>&1 || true
systemctl restart $NAME
healthy() { python3 - "$1" "${2:-}" <<'EOF'
import http.client, ssl, sys, time
port, host = int(sys.argv[1]), sys.argv[2]
for i in range(40):
    try:
        c = http.client.HTTPSConnection(host, port, timeout=5) if host else http.client.HTTPConnection('127.0.0.1', port, timeout=5)
        c.request('GET', '/health'); r = c.getresponse()
        if r.status == 200 and r.read(3) == b'ok ': sys.exit(0)
    except (OSError, ssl.SSLError, http.client.HTTPException): pass
    time.sleep(0.4)
sys.exit(1)
EOF
}
healthy "$PORT" || { journalctl -u $NAME -n 25 --no-pager 2>/dev/null || true; die "the ERP did not start. The lines above say why."; }
ok "running on this server only (127.0.0.1:$PORT), as its own user"

# ------------------------------------------------------------------ 3. the address
say "3. The address https://$DOMAIN"
MINE=" ${MY_IPS:-$(hostname -I 2>/dev/null)} "
THERE=$(getent ahostsv4 "$DOMAIN" 2>/dev/null | awk '{print $1}' | sort -u | tr '\n' ' ' || true)
HERE=$(echo "$MINE" | tr ' ' '\n' | grep -E '^[0-9]+\.' | grep -vE '^(10\.|127\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.)' | head -1 || true)
[ -n "$THERE" ] || die "the name $DOMAIN does not exist yet.\n\n  At GoDaddy (your domain, DNS) add one record:   Type A   Name ${DOMAIN%%.*}   Value ${HERE:-the address of this server}\n\n  Wait a few minutes, then run this again. The ERP itself is installed and running."
[ -z "$HERE" ] || for ip in $THERE; do case "$MINE" in *" $ip "*) ;; *) die "$DOMAIN points to $ip, but this server is ${HERE:-$MINE}.\n  Change the A record at GoDaddy, wait a few minutes, then run this again." ;; esac; done
ok "the name points to this server"

V6=; [ -s /proc/net/if_inet6 ] && V6=yes
# from nginx 1.25.1 on, HTTP/2 can be switched on for one website alone; before that it would change the others, so it stays off
H2=; [ "$(printf '1.25.1\n%s\n' "$(nginx -v 2>&1 | sed -n 's/.*nginx\/\([0-9.]*\).*/\1/p')" | sort -V | head -1)" = 1.25.1 ] && H2=yes
site() {   # site http | site https
  cat <<EOF
# Umbrella Fashion ERP. Written by $APP/server/install.sh
server {
    listen 80;${V6:+
    listen [::]:80;}
    server_name $DOMAIN;
    location ^~ /.well-known/acme-challenge/ { root $WEB; default_type text/plain; }
    location / { return 301 https://\$host\$request_uri; }
}
EOF
  [ "$1" = https ] || return 0
  cat <<EOF
server {
    listen 443 ssl;${V6:+
    listen [::]:443 ssl;}${H2:+
    http2 on;}
    server_name $DOMAIN;
    ssl_certificate $LIVE/fullchain.pem;
    ssl_certificate_key $LIVE/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_session_cache shared:umbrellaerp:2m;
    add_header Strict-Transport-Security "max-age=31536000" always;
    client_max_body_size 16m;
    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_connect_timeout 5s;
        proxy_read_timeout 150s;
        proxy_send_timeout 150s;
        proxy_request_buffering off;
        proxy_max_temp_file_size 0;
    }
}
EOF
}
put_site() {   # writes the file only if nginx accepts it, otherwise everything stays as it was
  local old=; [ -f "$CONF" ] && old=$(cat "$CONF")
  site "$1" > "$CONF"; [ -z "$LINK" ] || ln -sfn "$CONF" "$LINK"
  if ! nginx -t >/tmp/$NAME-nginx.log 2>&1; then
    if [ -n "$old" ]; then printf '%s\n' "$old" > "$CONF"; else rm -f "$CONF" ${LINK:+"$LINK"}; fi
    cat /tmp/$NAME-nginx.log >&2; die "nginx did not accept the new file, so it was taken out again. Your other websites are untouched."
  fi
  systemctl reload nginx || systemctl restart nginx
}
if [ ! -s "$LIVE/fullchain.pem" ]; then
  install -d -m 755 "$WEB/.well-known/acme-challenge"
  put_site http
  certbot certonly --webroot -w "$WEB" -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --deploy-hook "systemctl reload nginx" || die "Let’s Encrypt did not give a certificate. The lines above say why.\n  Often the DNS record is only a few minutes old: wait a little and run this again."
fi
put_site https
healthy 443 "$DOMAIN" || die "the ERP runs, but https://$DOMAIN does not answer. Is a firewall closing port 443?"
ok "https works, and the certificate renews itself"

# ------------------------------------------------------------------ done
say "The ERP is ready: https://$DOMAIN"
"$CMD" setup-link || true
echo "On this server you can use:  umbrella-erp status | update | reset | backup | logs"
