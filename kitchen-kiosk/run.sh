#!/usr/bin/env sh
set -e

export NODE_ENV="production"
export PORT="3080"
export DATA_DIR="/data"
export HA_OPTIONS_PATH="/data/options.json"

echo "[kitchen-kiosk] Starting Kitchen Kiosk Dashboard Home Assistant Add-on on port ${PORT}..."
exec node /app/server/index.js
