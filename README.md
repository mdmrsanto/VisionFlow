# VisionFlow

A local-first desktop and web media organizer built with React, TypeScript, Vite, and Electron. Organize large local picture collections across vaults with booru-style tagging, PIN-locked private vaults, stacked boolean search queries, duplicate detection, and a fast viewer.

## Screenshots

### Gallery & Sidebar Workspace
![VisionFlow Gallery Workspace](./media/1.png)

### Vault Manager & PIN-Locked Private Vaults
![VisionFlow Vault System](./media/2.png)

## Features

- **Local-First Vaults**: Index one or more local directories (e.g. `~/Pictures`), browse nested folders in Tree or List mode, and cache thumbnails locally on disk.
- **PIN-Locked Private Vaults**: Lock sensitive vaults with a passphrase/PIN so locked vault names and contents stay blurred and hidden until unlocked.
- **Booru-Style Tagging & Media Types**: Assign tags across customizable categories (`General`, `Artist`, `Series / Copyright`, `Character`, `Meta`, or custom categories), bulk-tag via the context menu, and filter by media type (`Animations`, `Photos`, or file format).
- **Stacked Search & Boolean Queries**: Press `Enter` in the search bar to stack filters cleanly with removable chips. Supports `AND`, `OR`, `NOT`, `XOR`, `NAND`, `XNOR`, regex, exact phrases, exclusions (`-viewed`, `-fav`), and namespaces (`tag:`, `artist:`, `folder:`, `path:`, `format:`, `mediaType:`).
- **Flexible Gallery & Fullscreen Viewer**: Grid, Masonry, and List layouts, Infinite or Paginated browsing, thumbnail size presets, fullscreen zoom/pan viewer, webtoon mode, filmstrip, metadata inspection, and per-vault session resume (**Continue**).
- **Duplicate Cleaner**: Scan vaults for duplicate images using perceptual and exact pixel hashing.
- **Desktop App & Local Web Server**: Runs natively in an Electron window or headless/browser mode on `http://127.0.0.1:3030` with a Linux system tray menu.

## Installation

### Option 1: AppImage (Linux x86_64)

1. Download the latest `VisionFlow-1.0.0-x86_64.AppImage` from the [Releases](https://github.com/mdmrsanto/VisionFlow/releases) page.
2. Make it executable and launch it:

```bash
chmod +x VisionFlow-1.0.0-x86_64.AppImage
./VisionFlow-1.0.0-x86_64.AppImage
```

If your system does not have FUSE (`libfuse2`) enabled, run:

```bash
./VisionFlow-1.0.0-x86_64.AppImage --appimage-extract-and-run
```

### Option 2: Run from Source

**Prerequisites:** [Node.js](https://nodejs.org/) (v20+) or [Bun](https://bun.sh/), and Git.

1. Clone the repository and install dependencies:

```bash
git clone https://github.com/mdmrsanto/VisionFlow.git
cd VisionFlow
bun install   # or: npm install
```

2. Run VisionFlow using the helper script `./manage.sh`:

```bash
./manage.sh desktop   # Build and open the native desktop window + system tray
./manage.sh serve     # Run the local server (http://127.0.0.1:3030) and open in browser
./manage.sh dev       # Start Vite dev server with hot reload
```

*(You can also run `npm run desktop`, `npm run serve`, or `npm run dev`.)*

3. Package your own AppImage:

```bash
./manage.sh dist      # Outputs to release/VisionFlow-1.0.0-x86_64.AppImage
```

## Useful Commands & Options

```bash
./manage.sh test      # Run TypeScript checks, build verification, and health check
./manage.sh status    # Check whether port 3030 is active
./manage.sh stop      # Stop any running VisionFlow server on port 3030
./manage.sh clean     # Clean build artifacts (dist/, release/)
```

Override the default port (`3030`) or disable auto-opening the browser:

```bash
bun run desktop -- --port=4040
VISIONFLOW_PORT=4040 bun run serve -- --no-browser
```

- **Database & Thumbnail Cache**: `~/.config/VisionFlow/` (`database.json` & `thumbnails/`)
- **Desktop Logs**: `~/.config/VisionFlow/visionflow.log`

## Project Layout

```text
src/         React frontend (gallery, viewer, vaults, tags, duplicates, search)
electron/    Electron desktop shell, system tray menu, and local HTTP/API server
scripts/     CLI scripts for running, building, testing, and AppImage packaging
build/       Application and tray icons
media/       Screenshots used in documentation
server.js    Standalone Node.js server entrypoint
```

## License

MIT © [mdmrsanto](https://github.com/mdmrsanto)
