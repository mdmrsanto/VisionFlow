#!/usr/bin/env bash
# VisionFlow Cache & Artifact Cleaning Script
# Cleans build outputs, packaging artifacts, and temporary caches.

set -e
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

echo "🧹 [VisionFlow Clean] Cleaning build directories and caches..."

rm -rf dist release .vite node_modules/.vite
rm -f visionflow.log

echo "✅ [VisionFlow Clean] Cleaned dist/, release/, and temporary caches."
