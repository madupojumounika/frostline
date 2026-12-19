#!/usr/bin/env bash
set -euo pipefail

APP_DIR=/opt/frostline
SERVICE_USER=frostline

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this script with sudo."
  exit 1
fi

apt-get update
apt-get install -y nginx git

if command -v node >/dev/null 2>&1; then
  node --version
else
  echo "Install Node.js 20 LTS before continuing."
  exit 1
fi

id "${SERVICE_USER}" >/dev/null 2>&1 || useradd --system --home-dir "${APP_DIR}" --shell /usr/sbin/nologin "${SERVICE_USER}"
install -d -o "${SERVICE_USER}" -g "${SERVICE_USER}" "${APP_DIR}"

echo "Place the repository at ${APP_DIR}, create server/.env, then run:"
echo "cd ${APP_DIR}/frostline-main/server && npm ci && npm test"
echo "Install frostline.service and nginx-frostline.conf before starting the service."
