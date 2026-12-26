#!/usr/bin/env bash
# VisionFlow Root Runner
# Forwards all arguments directly to scripts/manage.sh

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec "$PROJECT_ROOT/scripts/manage.sh" "$@"
