#!/usr/bin/env node
/**
 * VisionFlow standalone web server.
 *
 * Serves the built VisionFlow UI on http://127.0.0.1:3030 (default)
 * and automatically opens the user's default web browser.
 */

import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import { spawn, execSync } from 'child_process';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const { createAppServer, listenWithRetry, closeServer } = require('./electron/server.cjs');

const DEFAULT_PORT = 3030;
const argv = process.argv.slice(2);

// If running in a desktop GUI session, hand off to Electron in web-mode
// so that the Linux Mint Cinnamon system tray applet is displayed.
const electronBin = path.join(__dirname, 'node_modules', '.bin', 'electron');
if (!process.versions.electron && process.env.DISPLAY && !process.env.VISIONFLOW_HEADLESS && fs.existsSync(electronBin)) {
  console.log('[VisionFlow] Launching web server with Linux Mint Cinnamon system tray applet via Electron...');
  const child = spawn(electronBin, ['.', '--web-mode', ...argv], {
    stdio: 'inherit',
    cwd: __dirname,
    env: process.env,
  });
  child.on('exit', (code) => process.exit(code ?? 0));
  process.on('SIGINT', () => child.kill('SIGINT'));
  process.on('SIGTERM', () => child.kill('SIGTERM'));
  await new Promise(() => {});
}

function parsePort(args) {
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    const match = /^--port=(\d+)$/.exec(arg);
    if (match) return Number(match[1]);
    if (arg === '--port' && args[i + 1] && /^\d+$/.test(args[i + 1])) {
      return Number(args[i + 1]);
    }
    if (arg === '-p' && args[i + 1] && /^\d+$/.test(args[i + 1])) {
      return Number(args[i + 1]);
    }
  }
  const fromEnv = Number.parseInt(process.env.VISIONFLOW_PORT || process.env.PORT || '', 10);
  return Number.isInteger(fromEnv) && fromEnv > 0 && fromEnv < 65536 ? fromEnv : DEFAULT_PORT;
}

const noBrowser = argv.includes('--no-browser') || process.env.VISIONFLOW_NO_BROWSER === '1';
const port = parsePort(argv);
const rootDir = path.join(__dirname, 'dist');
const indexPath = path.join(rootDir, 'index.html');

if (!fs.existsSync(indexPath)) {
  console.log('[VisionFlow] dist/index.html not found. Building UI bundle...');
  try {
    execSync('npm run build', { stdio: 'inherit', cwd: __dirname });
  } catch (err) {
    console.error('[VisionFlow] Build failed. Please run "npm run build" first.');
    process.exit(1);
  }
}

function openBrowser(targetUrl) {
  const platform = process.platform;
  let cmd = 'xdg-open';
  let args = [targetUrl];

  if (platform === 'darwin') {
    cmd = 'open';
  } else if (platform === 'win32') {
    cmd = 'cmd.exe';
    args = ['/c', 'start', targetUrl];
  }

  try {
    const child = spawn(cmd, args, { detached: true, stdio: 'ignore' });
    child.on('error', (err) => console.warn('[VisionFlow] Could not open browser:', err.message));
    child.unref();
  } catch (err) {
    console.warn('[VisionFlow] Could not open browser:', err.message);
  }
}

let activeServer = null;
let shuttingDown = false;

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('\n[VisionFlow] Gracefully stopping server (PID %d)...', process.pid);
  closeServer(activeServer, 1000).then(() => {
    console.log('[VisionFlow] Server cleanly stopped.');
    process.exit(exitCode);
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
process.on('SIGHUP', () => shutdown(0));

async function main() {
  const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
  const version = packageJson.version || '1.0.0';

  activeServer = createAppServer({
    rootDir,
    getPort: () => port,
    getVersion: () => version,
    log: (msg) => {
      if (process.env.DEBUG) console.log('[VisionFlow HTTP]', msg);
    },
  });

  try {
    await listenWithRetry(activeServer, port, {
      host: '127.0.0.1',
      attempts: 20,
      delayMs: 200,
      log: console.log,
    });
  } catch (err) {
    console.error(`[VisionFlow] Fatal: Failed to bind to port ${port}:`, err.message);
    process.exit(1);
  }

  const url = `http://127.0.0.1:${port}`;
  console.log('╔═══════════════════════════════════════════════════════╗');
  console.log(`║  VisionFlow v${version} Web Server Running               ║`);
  console.log(`║  URL:  ${url.padEnd(46)} ║`);
  console.log(`║  PID:  ${String(process.pid).padEnd(46)} ║`);
  console.log(`║  Port: ${String(port).padEnd(46)} ║`);
  console.log('║  Press Ctrl+C to stop the server gracefully           ║');
  console.log('╚═══════════════════════════════════════════════════════╝');

  if (!noBrowser) {
    console.log('[VisionFlow] Auto-opening default browser at', url);
    openBrowser(url);
  }
}

main().catch((err) => {
  console.error('[VisionFlow] Startup error:', err);
  process.exit(1);
});
