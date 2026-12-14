#!/usr/bin/env bash
# Déploiement initial de Yobu sur une VM Oracle Cloud Always Free (Ubuntu 24.04 ARM64).
# Usage : ADMIN_PASSWORD='motdepasse' DOMAIN='yobu.exemple.com' bash setup.sh
# Le domaine est optionnel : sans lui, le site reste accessible en HTTP sur l'IP publique.
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/Salim220/yobu.git}"
BRANCH="${BRANCH:-main}"
APP_DIR="${APP_DIR:-/opt/yobu}"
DATA_DIR="${YOBU_DATA_DIR:-/var/lib/yobu/data}"
UPLOAD_DIR="${YOBU_UPLOAD_DIR:-/var/lib/yobu/uploads}"
IMAGES_DIR="${YOBU_PRODUCT_IMAGES_DIR:-/var/lib/yobu/images/products}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-}"
DOMAIN="${DOMAIN:-}"
EMAIL="${EMAIL:-${ADMIN_EMAIL:-}}"
APP_USER="${APP_USER:-$(id -un)}"
[ "$APP_USER" = "root" ] && APP_USER="ubuntu"

if [ "$(id -u)" -eq 0 ]; then SUDO=""; else SUDO="sudo"; fi

echo "==> Vérification des paramètres"
if [ -z "$ADMIN_PASSWORD" ]; then
  read -r -s -p "Mot de passe admin : " ADMIN_PASSWORD
  echo
fi
if [ ${#ADMIN_PASSWORD} -lt 8 ]; then
  echo "Erreur : ADMIN_PASSWORD doit contenir au moins 8 caractères." >&2
  exit 1
fi

echo "==> Installation de Node.js, nginx et git"
curl -fsSL https://deb.nodesource.com/setup_22.x | $SUDO bash -
$SUDO env DEBIAN_FRONTEND=noninteractive apt-get update -y
$SUDO env DEBIAN_FRONTEND=noninteractive apt-get install -y nodejs nginx git ca-certificates curl rsync

echo "==> Récupération du code depuis GitHub"
if [ ! -d "$APP_DIR/.git" ]; then
  $SUDO mkdir -p "$(dirname "$APP_DIR")"
  $SUDO git clone "$REPO_URL" "$APP_DIR"
fi
$SUDO chown -R "$APP_USER:$APP_USER" "$APP_DIR"
cd "$APP_DIR"
git fetch origin "$BRANCH"
git reset --hard "origin/$BRANCH"

echo "==> Préparation du stockage persistant"
$SUDO mkdir -p "$DATA_DIR" "$UPLOAD_DIR" "$IMAGES_DIR"
for file in products.json seed-products.json sync-state.json; do
  if [ ! -f "$DATA_DIR/$file" ] && [ -f "$APP_DIR/server/data/$file" ]; then
    cp "$APP_DIR/server/data/$file" "$DATA_DIR/$file"
  fi
done
# Ajoute les visuels du dépôt sans écraser ceux ajoutés depuis l'admin.
if [ -d "$APP_DIR/public/images/products" ]; then
  cp -n "$APP_DIR"/public/images/products/* "$IMAGES_DIR/" 2>/dev/null || true
fi
$SUDO chown -R "$APP_USER:$APP_USER" "$DATA_DIR" "$UPLOAD_DIR" "$IMAGES_DIR"

echo "==> Configuration de l'environnement"
env_escape() {
  printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' -e 's/\$/\\$/g' -e 's/`/\\`/g'
}
$SUDO tee /etc/yobu.env >/dev/null <<EOF
NODE_ENV=production
PORT=3001
ADMIN_PASSWORD="$(env_escape "$ADMIN_PASSWORD")"
AUTO_SYNC=0
WA_SYNC_AVAILABLE=0
YOBU_DATA_DIR=$DATA_DIR
YOBU_UPLOAD_DIR=$UPLOAD_DIR
YOBU_PRODUCT_IMAGES_DIR=$IMAGES_DIR
EOF
$SUDO chmod 600 /etc/yobu.env

echo "==> Installation des dépendances et compilation"
npm ci --no-audit --no-fund
npm run build

echo "==> Création du service systemd"
NPM_BIN="$(command -v npm)"
$SUDO tee /etc/systemd/system/yobu.service >/dev/null <<EOF
[Unit]
Description=Yobu - vitrine et API
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$APP_USER
Group=$APP_USER
WorkingDirectory=$APP_DIR
EnvironmentFile=/etc/yobu.env
ExecStart=$NPM_BIN start
Restart=always
RestartSec=5
TimeoutStopSec=20
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
EOF

echo "==> Configuration du reverse proxy nginx"
SERVER_NAME="_"
[ -n "$DOMAIN" ] && SERVER_NAME="$DOMAIN"
$SUDO tee /etc/nginx/sites-available/yobu >/dev/null <<EOF
server {
    listen 80 default_server;
    server_name $SERVER_NAME;
    client_max_body_size 8m;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 120s;
    }
}
EOF
$SUDO rm -f /etc/nginx/sites-enabled/default
$SUDO ln -sfn /etc/nginx/sites-available/yobu /etc/nginx/sites-enabled/yobu
$SUDO nginx -t

if [ -n "$DOMAIN" ]; then
  echo "==> Certificat HTTPS (le DNS doit déjà pointer vers cette VM)"
  [ -z "$EMAIL" ] && EMAIL="admin@$DOMAIN"
  $SUDO env DEBIAN_FRONTEND=noninteractive apt-get install -y certbot python3-certbot-nginx
  if ! $SUDO certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$EMAIL" --redirect; then
    echo "⚠ Certbot a échoué : vérifiez le DNS, puis relancez :" >&2
    echo "  sudo certbot --nginx -d $DOMAIN" >&2
  fi
fi

echo "==> Démarrage des services"
$SUDO systemctl daemon-reload
$SUDO systemctl enable --now yobu
$SUDO systemctl restart yobu
$SUDO systemctl enable --now nginx
$SUDO systemctl reload nginx

sleep 3
echo
echo "==> État du déploiement"
$SUDO systemctl --no-pager --lines=8 status yobu || true
curl -fsS http://127.0.0.1:3001/api/health || true
echo
if [ -n "$DOMAIN" ]; then
  echo "Site   : https://$DOMAIN"
  echo "Admin  : https://$DOMAIN/admin"
else
  echo "Site   : http://$(curl -fsS https://api.ipify.org 2>/dev/null || echo '<IP-publique>')"
  echo "Admin  : /admin"
fi
echo "Logs   : sudo journalctl -u yobu -f"
