#!/usr/bin/env bash
set -euo pipefail

APP_ROOT="/opt/cdeclass"
APP_DIR="$APP_ROOT/app"
SHARED_DIR="$APP_ROOT/shared"
TMP_DIR="$APP_ROOT/app.new"
ARCHIVE="/root/deploy-webapp-kelas.tar.gz"

mkdir -p "$APP_ROOT" "$SHARED_DIR"
rm -rf "$TMP_DIR"
mkdir -p "$TMP_DIR"

tar -xzf "$ARCHIVE" -C "$TMP_DIR"

if [ -f "$APP_DIR/.env" ]; then
  cp "$APP_DIR/.env" "$TMP_DIR/.env"
else
  SESSION_SECRET="$(openssl rand -hex 32)"
  cat > "$TMP_DIR/.env" <<EOF
PORT=3000
SESSION_SECRET=$SESSION_SECRET
SQLITE_PATH=$SHARED_DIR/kelas.db
EOF
fi

cd "$TMP_DIR"
npm install --omit=dev
npm run init-db

rm -rf "$APP_DIR.prev"
if [ -d "$APP_DIR" ]; then
  mv "$APP_DIR" "$APP_DIR.prev"
fi
mv "$TMP_DIR" "$APP_DIR"

cd "$APP_DIR"
pm2 delete kelas-rps-co4-web || true
pm2 start ecosystem.config.js --only kelas-rps-co4-web
pm2 save

for attempt in {1..10}; do
  if curl -fsS http://127.0.0.1:3000/health; then
    exit 0
  fi
  sleep 1
done

pm2 logs kelas-rps-co4-web --lines 80 --nostream
exit 1
