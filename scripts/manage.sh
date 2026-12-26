#!/usr/bin/env bash
# ==============================================================================
# VisionFlow Development & Lifecycle Manager
# Master CLI entrypoint coordinating dev server, production server, desktop app,
# builds, AppImage distribution, tests, status telemetry, and clean shutdown.
# ==============================================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_ROOT"

# ANSI Colors
BOLD="\033[1m"
CYAN="\033[36m"
GREEN="\033[32m"
YELLOW="\033[33m"
BLUE="\033[34m"
MAGENTA="\033[35m"
RED="\033[31m"
RESET="\033[0m"

print_banner() {
  echo -e "${CYAN}${BOLD}"
  echo "  ╔═══════════════════════════════════════════════════════════╗"
  echo "  ║             VISIONFLOW DEVELOPMENT MANAGER                ║"
  echo "  ║          Local-First Image Viewer & App Architecture      ║"
  echo "  ╚═══════════════════════════════════════════════════════════╝"
  echo -e "${RESET}"
}

show_help() {
  print_banner
  echo -e "${BOLD}Usage:${RESET}"
  echo -e "  ./manage.sh ${GREEN}<command>${RESET} [options]"
  echo -e "  ./scripts/manage.sh ${GREEN}<command>${RESET} [options]"
  echo -e "  npm run manage -- ${GREEN}<command>${RESET} [options]"
  echo ""
  echo -e "${BOLD}Commands:${RESET}"
  echo -e "  ${GREEN}dev${RESET}, ${GREEN}start${RESET}       Start Vite development server with HMR on port 3030"
  echo -e "  ${GREEN}serve${RESET}, ${GREEN}web${RESET}       Run standalone production web server (auto-opens browser)"
  echo -e "  ${GREEN}desktop${RESET}, ${GREEN}app${RESET}     Launch native Electron desktop app with Linux Mint tray"
  echo -e "  ${GREEN}build${RESET}           Compile production web bundle (tsc check + vite build)"
  echo -e "  ${GREEN}dist${RESET}, ${GREEN}appimage${RESET}   Package Linux x86_64 Type 2 AppImage & copy to ~/Downloads"
  echo -e "  ${GREEN}test${RESET}, ${GREEN}check${RESET}      Run verification suite (TypeScript types, build, endpoints)"
  echo -e "  ${GREEN}status${RESET}          Check port 3030 status, active PID, and API health"
  echo -e "  ${GREEN}stop${RESET}            Gracefully terminate VisionFlow processes on port 3030"
  echo -e "  ${GREEN}clean${RESET}           Remove dist/, release/, and temporary caches"
  echo -e "  ${GREEN}help${RESET}, ${GREEN}-h${RESET}, ${GREEN}--help${RESET} Show this help menu"
  echo ""
  echo -e "${BOLD}Examples:${RESET}"
  echo -e "  ${YELLOW}./manage.sh dev${RESET}                 # Start dev server with hot reload"
  echo -e "  ${YELLOW}./manage.sh serve${RESET}               # Run production server & open browser"
  echo -e "  ${YELLOW}./manage.sh desktop${RESET}             # Launch native desktop application"
  echo -e "  ${YELLOW}./manage.sh dist${RESET}                # Build AppImage and send to ~/Downloads"
  echo -e "  ${YELLOW}./manage.sh status${RESET}              # Check if server is running on port 3030"
  echo -e "  ${YELLOW}./manage.sh stop${RESET}                # Stop running server and free port 3030"
  echo -e "  ${YELLOW}./manage.sh test${RESET}                # Run full verification check"
  echo ""
}

# Check argument
CMD="${1:-help}"
shift || true

case "$CMD" in
  dev|start)
    exec "$SCRIPT_DIR/dev.sh" "$@"
    ;;
  serve|web)
    exec "$SCRIPT_DIR/serve.sh" "$@"
    ;;
  desktop|app)
    exec "$SCRIPT_DIR/desktop.sh" "$@"
    ;;
  build)
    exec "$SCRIPT_DIR/build.sh" "$@"
    ;;
  dist|package|appimage)
    exec "$SCRIPT_DIR/dist.sh" "$@"
    ;;
  test|check|verify)
    exec "$SCRIPT_DIR/test.sh" "$@"
    ;;
  status|info)
    exec "$SCRIPT_DIR/status.sh" "$@"
    ;;
  stop|kill)
    exec "$SCRIPT_DIR/stop.sh" "$@"
    ;;
  clean)
    exec "$SCRIPT_DIR/clean.sh" "$@"
    ;;
  help|-h|--help)
    show_help
    exit 0
    ;;
  *)
    print_banner
    echo -e "${RED}❌ Unknown command: '$CMD'${RESET}"
    echo ""
    echo -e "Run ${YELLOW}./manage.sh --help${RESET} to view all available commands."
    exit 1
    ;;
esac
