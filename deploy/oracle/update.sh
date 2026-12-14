#!/usr/bin/env bash
# Mise à jour du code sur une VM déjà configurée par setup.sh.
# Les données du catalogue, les commandes, les images et les uploads restent intact.
set -euo pipefail

BRANCH="${BRANCH:-main}"
APP_DIR="${APP_DIR:-/opt/yobu}"
IMAGES_DIR="${YOBU_PRODUCT_IMAGES_DIR:-/var/lib/yobu/images/products}"

if [ "$(id -u)" -eq 0 ]; then SUDO=""; else SUDO="sudo"; fi

cd "$APP_DIR"
echo "==> Récupération de $BRANCH"
git fetch origin "$BRANCH"
git reset --hard "origin/$BRANCH"

echo "==> Compilation"
npm ci --no-audit --no-fund
npm run build

# Ajoute les nouveaux visuels présents dans le dépôt sans écraser les photos ajoutées en ligne.
if [ -d "$APP_DIR/public/images/products" ]; then
  cp -n "$APP_DIR"/public/images/products/* "$IMAGES_DIR/" 2>/dev/null || true
fi

echo "==> Redémarrage"
$SUDO systemctl restart yobu
sleep 3
curl -fsS http://127.0.0.1:3001/api/health
echo
echo "Mise à jour terminée. Logs : sudo journalctl -u yobu -f"
