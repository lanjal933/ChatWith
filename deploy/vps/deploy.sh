#!/usr/bin/env bash
# Publica frontend/ (lo commiteado en HEAD) en el VPS. Uso: bash deploy/vps/deploy.sh
set -euo pipefail
HOST=root@179.198.112.125
KEY="$HOME/.ssh/chatwith_vps"
ROOT="$(git rev-parse --show-toplevel)"
TMP="$(mktemp -d)"
git -C "$ROOT" archive --format=tar -o "$TMP/site.tar" HEAD:frontend
ssh -i "$KEY" -o BatchMode=yes "$HOST" 'mkdir -p /opt/chatwith-web/site.new'
scp -i "$KEY" -q "$TMP/site.tar" "$ROOT/deploy/vps/nginx.conf" "$ROOT/deploy/vps/docker-compose.yml" "$HOST:/opt/chatwith-web/"
ssh -i "$KEY" -o BatchMode=yes "$HOST" '
  set -e; cd /opt/chatwith-web
  rm -rf site.new && mkdir site.new && tar -xf site.tar -C site.new && rm -f site.new/.htaccess site.tar
  rm -rf site.old; [ -d site ] && mv site site.old; mv site.new site
  docker compose up -d --remove-orphans
  # El bind mount apunta al directorio viejo tras el mv: hay que reiniciar el contenedor
  docker restart chatwith-web >/dev/null
  echo "OK: $(ls site | wc -l) archivos publicados"'
rm -rf "$TMP"
