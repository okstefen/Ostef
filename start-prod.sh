#!/usr/bin/env bash
# Ostef AI — production launcher (Render / Railway / any host / local prod)
# Installs deps if missing, honours PORT and DATA_DIR from the environment.
set -e
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "📦 Installing dependencies..."
  npm install --omit=dev
fi

# DATA_DIR points to a persistent volume on cloud hosts; default to ./data locally
export DATA_DIR="${DATA_DIR:-$PWD/data}"
mkdir -p "$DATA_DIR"
export PORT="${PORT:-4321}"

echo "🎬 Ostef AI starting on port $PORT, data dir: $DATA_DIR"
exec node server/index.js
