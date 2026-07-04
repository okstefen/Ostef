#!/usr/bin/env bash
# Ostef AI — one-command launcher (macOS / Linux)
set -e
cd "$(dirname "$0")"

echo "🎬 Ostef AI — starting cinematic studio..."

if [ ! -d node_modules ]; then
  echo "📦 First run: installing dependencies..."
  npm install
fi

if [ ! -f .env ]; then
  echo "📝 Creating .env from template (add your REPLICATE_API_TOKEN for real video)..."
  cp .env.example .env
fi

PORT="${PORT:-4321}"
node server/index.js &
SERVER_PID=$!

# wait for server to come up, then open browser
sleep 2
URL="http://localhost:${PORT}"
if command -v open >/dev/null 2>&1; then open "$URL"
elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$URL"
fi
echo ""
echo "✅ Ostef AI is running at $URL"
echo "   (Ctrl+C to stop)"
wait $SERVER_PID
