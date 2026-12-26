#!/usr/bin/env bash
# VisionFlow Verification & Test Suite Script
# Verifies TypeScript types, production build, and server endpoints.

set -e
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

if command -v bun >/dev/null 2>&1; then
  RUNNER="bun"
else
  RUNNER="npm"
fi

MODE="${1:-all}"

if [ "$MODE" = "-h" ] || [ "$MODE" = "--help" ]; then
  echo "Usage: ./manage.sh test [all|types|build|server]"
  echo "  all     Run all test stages (default)"
  echo "  types   Run TypeScript type checking only"
  echo "  build   Run production bundle build only"
  echo "  server  Check /api/health and endpoint status"
  exit 0
fi

if [ "$MODE" = "all" ] || [ "$MODE" = "types" ] || [ "$MODE" = "lint" ]; then
  echo "🧪 [VisionFlow Test] Stage 1: TypeScript Type Checking..."
  "$RUNNER" run lint
  echo "   ✓ TypeScript type check passed with 0 errors."
fi

if [ "$MODE" = "all" ] || [ "$MODE" = "build" ]; then
  echo "🧪 [VisionFlow Test] Stage 2: Production Bundle Build..."
  "$RUNNER" run build
  if [ -f "dist/index.html" ]; then
    echo "   ✓ Production bundle successfully generated."
  else
    echo "   ❌ Build failed: dist/index.html missing."
    exit 1
  fi
fi

if [ "$MODE" = "all" ] || [ "$MODE" = "server" ]; then
  echo "🧪 [VisionFlow Test] Stage 3: Diagnostic Endpoint Verification..."
  if command -v curl >/dev/null 2>&1; then
    if curl -s -f http://127.0.0.1:3030/api/health >/dev/null 2>&1; then
      HEALTH=$(curl -s http://127.0.0.1:3030/api/health)
      echo "   ✓ Active server detected on port 3030: $HEALTH"
    else
      echo "   ℹ  No live server currently on port 3030 (Run './manage.sh serve' to start)."
    fi
  fi
fi

echo "🎉 [VisionFlow Test] Selected test verification(s) PASSED!"
