#!/usr/bin/env bash
# VisionFlow Production Build Script
# Typechecks with tsc and builds the Vite production bundle into dist/.

set -e
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

if command -v bun >/dev/null 2>&1; then
  RUNNER="bun"
else
  RUNNER="npm"
fi

echo "🔍 [VisionFlow] Running TypeScript type check..."
"$RUNNER" run lint

echo "📦 [VisionFlow] Building Vite production web bundle..."
"$RUNNER" run build

if [ -f "dist/index.html" ]; then
  SIZE=$(du -sh dist | awk '{print $1}')
  echo "✅ [VisionFlow] Production bundle successfully built in dist/ ($SIZE)"
else
  echo "❌ [VisionFlow] Build failed: dist/index.html was not generated."
  exit 1
fi
