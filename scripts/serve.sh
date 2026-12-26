#!/usr/bin/env bash
# VisionFlow Production Web Server Script
# Runs the standalone server (server.js) on port 3030 and auto-opens default browser.

set -e
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

if [ ! -f "dist/index.html" ]; then
  echo "⚠️  [VisionFlow] dist/index.html not found. Building production UI bundle first..."
  if command -v bun >/dev/null 2>&1; then
    bun run build
  else
    npm run build
  fi
fi

ELECTRON_BIN="$PROJECT_ROOT/node_modules/.bin/electron"

if [ -n "$DISPLAY" ] && [ -x "$ELECTRON_BIN" ]; then
  echo "🌐 [VisionFlow] Launching web server with Linux Mint Cinnamon system tray applet..."
  exec "$ELECTRON_BIN" . --web-mode "$@"
else
  echo "🌐 [VisionFlow] Launching standalone web server..."
  exec node server.js "$@"
fi
