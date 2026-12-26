#!/usr/bin/env bash
# VisionFlow Process Termination Script
# Gracefully stops running VisionFlow server/process on port 3030.

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

PORT="${1:-3030}"

PIDS=$(lsof -ti :"$PORT" 2>/dev/null || true)

if [ -z "$PIDS" ]; then
  echo "⚪ [VisionFlow Stop] No running processes detected on port $PORT."
  exit 0
fi

echo "🛑 [VisionFlow Stop] Terminating process(es) on port $PORT (PID: $PIDS)..."

for PID in $PIDS; do
  kill -15 "$PID" 2>/dev/null || true
done

# Wait up to 3 seconds for graceful shutdown
WAITED=0
while [ $WAITED -lt 15 ]; do
  STILL_ALIVE=$(lsof -ti :"$PORT" 2>/dev/null || true)
  if [ -z "$STILL_ALIVE" ]; then
    echo "✅ [VisionFlow Stop] Port $PORT cleanly freed."
    exit 0
  fi
  sleep 0.2
  WAITED=$((WAITED + 1))
done

# Fallback force kill if still lingering
STILL_ALIVE=$(lsof -ti :"$PORT" 2>/dev/null || true)
if [ -n "$STILL_ALIVE" ]; then
  echo "⚠️  [VisionFlow Stop] Force terminating lingering PID $STILL_ALIVE..."
  for PID in $STILL_ALIVE; do
    kill -9 "$PID" 2>/dev/null || true
  done
  echo "✅ [VisionFlow Stop] Port $PORT forcefully cleared."
fi
