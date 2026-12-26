#!/usr/bin/env bash
# VisionFlow Development Server Script
# Runs Vite dev server on port 3030 with hot module replacement (HMR).

set -e
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

if command -v bun >/dev/null 2>&1; then
  RUNNER="bun"
else
  RUNNER="npm"
fi

echo "🚀 [VisionFlow] Starting development server with HMR on port 3030 ($RUNNER)..."
exec "$RUNNER" run dev "$@"
