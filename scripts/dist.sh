#!/usr/bin/env bash
# VisionFlow AppImage Packaging Script
# Compiles bundle, builds Linux x86_64 Type 2 AppImage, and copies to ~/Downloads.

set -e
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

if command -v bun >/dev/null 2>&1; then
  RUNNER="bun"
else
  RUNNER="npm"
fi

echo "📦 [VisionFlow] Starting AppImage packaging pipeline..."
"$RUNNER" run dist "$@"

echo "🎉 [VisionFlow] AppImage packaging complete! Check your ~/Downloads directory."
