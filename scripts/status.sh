#!/usr/bin/env bash
# VisionFlow Process & Port Status Script
# Checks whether VisionFlow or port 3030 is currently active.

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

PORT="${1:-3030}"

echo "📊 [VisionFlow Status] Checking port $PORT and running processes..."

PIDS=$(lsof -ti :"$PORT" 2>/dev/null || true)

if [ -n "$PIDS" ]; then
  echo "🟢 Active process(es) listening on port $PORT:"
  for PID in $PIDS; do
    CMD=$(ps -p "$PID" -o comm= 2>/dev/null || echo "unknown")
    ARGS=$(ps -p "$PID" -o args= 2>/dev/null || echo "")
    echo "   • PID $PID ($CMD): $ARGS"
  done

  if command -v curl >/dev/null 2>&1; then
    HEALTH=$(curl -s --max-time 2 "http://127.0.0.1:$PORT/api/health" 2>/dev/null || true)
    if [ -n "$HEALTH" ]; then
      echo "   ✓ Health Check API Response:"
      echo "     $HEALTH"
    fi
  fi
else
  echo "⚪ No active process listening on port $PORT."
fi
