#!/usr/bin/env bash
# VisionFlow Native Desktop Shell Script
# Runs Electron with desktop window, Linux Mint Cinnamon tray applet on port 3030.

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

if command -v bun >/dev/null 2>&1; then
  RUNNER="bun"
else
  RUNNER="npm"
fi

echo "🖥️  [VisionFlow] Launching Electron desktop application..."
exec "$RUNNER" run desktop "$@"
