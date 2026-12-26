'use strict';

/**
 * VisionFlow desktop shell & application runner.
 *
 * Runs the UI on http://127.0.0.1:3030 (default).
 *
 * Modes:
 *   - Native Desktop Mode (Default):
 *       Opens an Electron BrowserWindow with full local UI controls,
 *       shows the Linux Mint Cinnamon tray applet, and does NOT auto-open an external browser.
 *   - Webapp Mode (--web-mode or via standalone server.js):
 *       Runs local HTTP server on port 3030, shows the tray applet,
 *       and automatically opens the default web browser.
 *
 * Tray Applet Context Menu:
 *   1. VisionFlow • running on port <port> (status line)
 *   2. Open in Default Browser
 *   3. Separator
 *   4. Restart VisionFlow (detached watcher script, safe from AppImage mount unmounting)
 *   5. Exit VisionFlow (graceful shutdown of sockets, server, tray, window, and process)
 */

const { app, BrowserWindow, Tray, Menu, shell, dialog, nativeImage } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { createAppServer, listenWithRetry, closeServer } = require('./server.cjs');

const APP_NAME = 'VisionFlow';
const DEFAULT_PORT = 3030;
const PORT_RETRY_ATTEMPTS = 40;
const PORT_RETRY_DELAY_MS = 250;

const FALLBACK_TRAY_ICON_BASE64 =
  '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';

const state = {
  mainWindow: null,
  server: null,
  tray: null,
  port: DEFAULT_PORT,
  url: 'http://127.0.0.1:' + DEFAULT_PORT,
  isWebMode: false,
  isMinimizedStart: false,
  shuttingDown: false,
  logStream: null,
  logFilePath: null,
  pendingLogLines: [],
};

// ---------------------------------------------------------------------------
// Logging
// ---------------------------------------------------------------------------

function logPath() {
  try {
    const dir = app.getPath('userData');
    fs.mkdirSync(dir, { recursive: true });
    return path.join(dir, 'visionflow.log');
  } catch {
    return path.join(os.tmpdir(), 'visionflow.log');
  }
}

function initLogging() {
  try {
    state.logFilePath = logPath();
    try {
      const stat = fs.statSync(state.logFilePath);
      if (stat.size > 1024 * 1024) fs.truncateSync(state.logFilePath, 0);
    } catch {
      /* file does not exist yet */
    }
    state.logStream = fs.createWriteStream(state.logFilePath, { flags: 'a' });
    for (const line of state.pendingLogLines) state.logStream.write(line + '\n');
    state.pendingLogLines.length = 0;
  } catch (err) {
    console.error('cannot open log file', err);
  }
}

function formatArg(arg) {
  if (arg instanceof Error) return arg.stack || arg.message;
  if (typeof arg === 'string') return arg;
  try {
    return JSON.stringify(arg);
  } catch {
    return String(arg);
  }
}

function log(...args) {
  const line =
    '[' + new Date().toISOString() + '] [pid ' + process.pid + '] ' +
    args.map(formatArg).join(' ');
  console.log(line);
  if (state.logStream && !state.logStream.destroyed) {
    try {
      state.logStream.write(line + '\n');
    } catch {
      /* ignore */
    }
  } else if (!state.logFilePath) {
    state.pendingLogLines.push(line);
    if (state.pendingLogLines.length > 200) state.pendingLogLines.shift();
  }
}

// ---------------------------------------------------------------------------
// Port / CLI Flags
// ---------------------------------------------------------------------------

function printHelp() {
  console.log(`
VisionFlow Desktop & Webapp

Usage:
  visionflow [options]

Options:
  --web-mode            Run in webapp mode (serves UI on localhost and opens in default browser)
  --no-browser          Disable auto-opening the browser (used with --web-mode)
  --port=<port>, -p     Set the server listening port (default: ${DEFAULT_PORT})
  --hidden, --minimized Start minimized to the system tray
  --help, -h            Show this help message and exit
  --version, -v         Show version and exit
`);
}

function parseCli(argv) {
  if (argv.includes('--help') || argv.includes('-h')) {
    printHelp();
    process.exit(0);
  }
  if (argv.includes('--version') || argv.includes('-v')) {
    console.log(`${APP_NAME} v${app.getVersion()}`);
    process.exit(0);
  }

  state.isWebMode = argv.includes('--web-mode') || process.env.VISIONFLOW_WEB_MODE === '1';
  state.isMinimizedStart = argv.includes('--hidden') || argv.includes('--minimized');

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const match = /^--port=(\d+)$/.exec(arg);
    if (match) {
      state.port = Number(match[1]);
      break;
    }
    if ((arg === '--port' || arg === '-p') && argv[i + 1] && /^\d+$/.test(argv[i + 1])) {
      state.port = Number(argv[i + 1]);
      break;
    }
  }

  if (!isValidPort(state.port)) {
    const fromEnv = Number.parseInt(process.env.VISIONFLOW_PORT || '', 10);
    state.port = isValidPort(fromEnv) ? fromEnv : DEFAULT_PORT;
  }
}

function isValidPort(port) {
  return Number.isInteger(port) && port > 0 && port < 65536;
}

function browserDisabled(argv) {
  return process.env.VISIONFLOW_NO_BROWSER === '1' || argv.includes('--no-browser');
}

// ---------------------------------------------------------------------------
// Assets & Paths
// ---------------------------------------------------------------------------

function assetPath(fileName) {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'build', fileName)
    : path.join(__dirname, '..', 'build', fileName);
}

function loadTrayIcon() {
  for (const fileName of ['tray-icon.png', 'icon.png']) {
    try {
      const candidate = assetPath(fileName);
      if (!fs.existsSync(candidate)) continue;
      const image = nativeImage.createFromPath(candidate);
      if (!image.isEmpty()) return image;
    } catch (err) {
      log('cannot load tray icon ' + fileName + ':', err);
    }
  }
  log('tray icon assets missing, using embedded fallback');
  return nativeImage.createFromDataURL('data:image/png;base64,' + FALLBACK_TRAY_ICON_BASE64);
}

// ---------------------------------------------------------------------------
// Browser / Native Window
// ---------------------------------------------------------------------------

function openInBrowser() {
  const url = state.url;
  log('open in default browser:', url);
  try {
    const result = shell.openExternal(url);
    if (result && typeof result.catch === 'function') {
      result.catch((err) => {
        log('shell.openExternal failed, falling back to xdg-open:', err);
        xdgOpen(url);
      });
    }
  } catch (err) {
    log('shell.openExternal threw, falling back to xdg-open:', err);
    xdgOpen(url);
  }
}

function xdgOpen(url) {
  try {
    const child = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' });
    child.on('error', (err) => log('xdg-open failed:', err));
    child.unref();
  } catch (err) {
    log('xdg-open threw:', err);
  }
}

function createMainWindow() {
  if (state.mainWindow) {
    if (state.mainWindow.isMinimized()) state.mainWindow.restore();
    state.mainWindow.show();
    state.mainWindow.focus();
    return;
  }

  const iconCandidate = assetPath('icon.png');
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: APP_NAME,
    icon: fs.existsSync(iconCandidate) ? iconCandidate : undefined,
    show: !state.isMinimizedStart,
    backgroundColor: '#090d16',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  win.loadURL(state.url);

  // Crash telemetry and auto-recovery for the renderer process
  win.webContents.on('render-process-gone', (event, details) => {
    log('Renderer process gone:', details.reason, 'exitCode:', details.exitCode);
    if (!state.shuttingDown) {
      log('Attempting auto-recovery for desktop window...');
      setTimeout(() => {
        try {
          if (win && !win.isDestroyed()) {
            win.webContents.reload();
          }
        } catch (err) {
          log('Failed to reload crashed window:', err);
        }
      }, 1000);
    }
  });

  win.webContents.on('unresponsive', () => {
    log('Warning: Desktop window renderer became unresponsive');
  });

  win.webContents.on('responsive', () => {
    log('Desktop window renderer recovered responsiveness');
  });

  // Forward renderer console errors and warnings to visionflow.log
  win.webContents.on('console-message', (event, level, message, line, sourceId) => {
    if (level >= 2) {
      log(`[Renderer ${level === 3 ? 'ERROR' : 'WARN'}] ${message} (${sourceId}:${line})`);
    }
  });

  // External web links open in default web browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.on('close', (e) => {
    if (state.shuttingDown) return;
    if (state.tray) {
      // Minimize to system tray instead of killing server
      e.preventDefault();
      win.hide();
      log('desktop window hidden to tray');
    } else {
      gracefulExit(0);
    }
  });

  win.on('show', () => {
    if (state.tray) state.tray.setContextMenu(Menu.buildFromTemplate(trayMenuTemplate()));
  });
  win.on('hide', () => {
    if (state.tray) state.tray.setContextMenu(Menu.buildFromTemplate(trayMenuTemplate()));
  });

  win.on('closed', () => {
    state.mainWindow = null;
    if (state.tray) state.tray.setContextMenu(Menu.buildFromTemplate(trayMenuTemplate()));
  });

  state.mainWindow = win;
  log('native desktop window created');
}

function toggleMainWindow() {
  if (!state.mainWindow) {
    createMainWindow();
    return;
  }
  if (state.mainWindow.isVisible()) {
    if (state.mainWindow.isFocused()) {
      state.mainWindow.hide();
    } else {
      state.mainWindow.focus();
    }
  } else {
    state.mainWindow.show();
    state.mainWindow.focus();
  }
  if (state.tray) {
    state.tray.setContextMenu(Menu.buildFromTemplate(trayMenuTemplate()));
  }
}

// ---------------------------------------------------------------------------
// Linux Mint Cinnamon System Tray Applet
// ---------------------------------------------------------------------------

function trayMenuTemplate() {
  if (state.isWebMode) {
    return [
      {
        label: '● VisionFlow Webapp  •  Port ' + state.port,
        enabled: false,
      },
      {
        label: 'Open Webapp in Browser  (' + state.url + ')',
        click: () => openInBrowser(),
      },
      { type: 'separator' },
      {
        label: 'Restart Web Server',
        click: () => restartApp(),
      },
      {
        label: 'Exit Webapp',
        click: () => gracefulExit(0),
      },
    ];
  }

  return [
    {
      label: '● VisionFlow Desktop App  •  Port ' + state.port,
      enabled: false,
    },
    {
      label: state.mainWindow && state.mainWindow.isVisible() ? 'Hide Desktop Window' : 'Show Desktop Window',
      click: () => toggleMainWindow(),
    },
    {
      label: 'Open in Default Browser  (' + state.url + ')',
      click: () => openInBrowser(),
    },
    { type: 'separator' },
    {
      label: 'Restart Desktop App',
      click: () => restartApp(),
    },
    {
      label: 'Exit Desktop App',
      click: () => gracefulExit(0),
    },
  ];
}

function createTray() {
  try {
    const tray = new Tray(loadTrayIcon());
    const tooltip = state.isWebMode
      ? `VisionFlow Webapp • ${state.url}`
      : `VisionFlow Desktop • Native App (Port ${state.port})`;
    tray.setToolTip(tooltip);
    tray.setContextMenu(Menu.buildFromTemplate(trayMenuTemplate()));

    tray.on('click', () => {
      if (!state.isWebMode) {
        toggleMainWindow();
      } else {
        try {
          tray.popUpContextMenu();
        } catch (err) {
          log('popUpContextMenu failed:', err);
        }
      }
    });

    tray.on('double-click', () => {
      openInBrowser();
    });

    state.tray = tray;
    log('Linux Mint tray indicator created');
  } catch (err) {
    log('tray creation failed (server still operational):', err);
    state.tray = null;
  }
}

// ---------------------------------------------------------------------------
// Lifecycle & Crash Prevention
// ---------------------------------------------------------------------------

function fatal(message) {
  log('FATAL:', message);
  try {
    dialog.showErrorBox(APP_NAME, message);
  } catch (err) {
    log('cannot show error box:', err);
  }
  setTimeout(() => {
    try {
      app.exit(1);
    } catch {
      process.exit(1);
    }
  }, 200);
}

function restartApp() {
  if (state.shuttingDown) return;
  log('restart requested from tray');

  try {
    const appImage = process.env.APPIMAGE;
    const exe = appImage || process.execPath;
    const args = appImage ? [] : [app.getAppPath()];
    args.push('--port=' + state.port);
    if (state.isWebMode) args.push('--web-mode');

    // Wait for current PID to disappear, then spawn new instance
    const script =
      'n=0; while kill -0 ' + process.pid + ' 2>/dev/null && [ "$n" -lt 300 ]; do sleep 0.1; n=$((n+1)); done; ' +
      'sleep 0.3; exec "$0" "$@"';

    const child = spawn('/bin/sh', ['-c', script, exe, ...args], {
      detached: true,
      stdio: 'ignore',
      cwd: os.homedir(),
      env: { ...process.env, VISIONFLOW_RESTARTED: '1' },
    });
    child.on('error', (err) => log('restart watcher spawn error:', err));
    child.unref();
    log('restart watcher spawned successfully (PID %d)', child.pid);
  } catch (err) {
    log('restart failed, staying alive:', err);
    try {
      dialog.showErrorBox(APP_NAME, 'Could not restart ' + APP_NAME + ': ' + err.message);
    } catch {}
    return;
  }

  setTimeout(() => gracefulExit(0), 120);
}

function gracefulExit(code) {
  const exitCode = typeof code === 'number' ? code : 0;
  if (state.shuttingDown) return;
  state.shuttingDown = true;
  log('shutdown requested (code ' + exitCode + ')');

  if (state.mainWindow) {
    try {
      state.mainWindow.destroy();
    } catch (err) {
      log('window destroy failed:', err);
    }
    state.mainWindow = null;
  }

  if (state.tray) {
    try {
      state.tray.destroy();
    } catch (err) {
      log('tray destroy failed:', err);
    }
    state.tray = null;
  }

  const hardTimeout = setTimeout(() => {
    log('shutdown hard timeout reached, forcing exit');
    try {
      app.exit(exitCode);
    } catch {
      process.exit(exitCode);
    }
  }, 1500);

  Promise.resolve(closeServer(state.server, 800))
    .catch((err) => log('server close failed:', err))
    .then(() => {
      state.server = null;
      log('shutdown complete');
      clearTimeout(hardTimeout);
      try {
        if (state.logStream && !state.logStream.destroyed) {
          state.logStream.end(() => app.exit(exitCode));
        } else {
          app.exit(exitCode);
        }
      } catch {
        app.exit(exitCode);
      }
    });
}

async function start() {
  initLogging();
  const argv = process.argv.slice(1);
  parseCli(argv);
  state.url = 'http://127.0.0.1:' + state.port;

  log('starting VisionFlow', {
    version: app.getVersion(),
    port: state.port,
    isWebMode: state.isWebMode,
    packaged: app.isPackaged,
    appImage: process.env.APPIMAGE || null,
    pid: process.pid,
  });

  const rootDir = path.join(app.getAppPath(), 'dist');
  const indexPath = path.join(rootDir, 'index.html');
  if (!fs.existsSync(indexPath)) {
    fatal(
      'The UI bundle is missing.\n\nExpected: ' + indexPath +
      '\n\nRun "npm run build" before starting the desktop app.'
    );
    return;
  }

  const isExplicitPort = argv.some(
    (arg) => arg.startsWith('--port=') || arg === '--port' || arg === '-p'
  );

  state.server = createAppServer({
    rootDir,
    getPort: () => state.port,
    getVersion: () => app.getVersion(),
    nativeImage,
    log,
  });

  try {
    const bound = await listenWithRetry(state.server, state.port, {
      attempts: isExplicitPort ? PORT_RETRY_ATTEMPTS : 4,
      allowFallbackPort: !isExplicitPort,
      delayMs: PORT_RETRY_DELAY_MS,
      log,
    });
    if (bound && bound.port) {
      state.port = bound.port;
      state.url = 'http://127.0.0.1:' + state.port;
    }
  } catch (err) {
    const code = err && err.code ? err.code : '';
    fatal(
      'Could not start ' + APP_NAME + ' on ' + state.url + '.' +
      (code === 'EADDRINUSE'
        ? '\n\nPort ' + state.port + ' is already in use by another program.'
        : '\n\n' + (err && err.message ? err.message : String(err))) +
      '\n\nStart with "--port=" to pick another port.'
    );
    return;
  }

  log('http server listening on ' + state.url);
  createTray();

  if (state.isWebMode) {
    // Web Mode: Open in browser
    if (!browserDisabled(argv)) {
      openInBrowser();
    } else {
      log('browser auto-open suppressed via flag');
    }
  } else {
    // Native Desktop Mode: Open native desktop window (no browser auto-open)
    createMainWindow();
  }
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

if (process.env.APPIMAGE) {
  // AppImage sandbox flags to ensure smooth launching across all distros
  app.commandLine.appendSwitch('no-sandbox');
  app.commandLine.appendSwitch('disable-setuid-sandbox');
  app.commandLine.appendSwitch('disable-dev-shm-usage');
}

process.on('uncaughtException', (err) => log('uncaughtException:', err));
process.on('unhandledRejection', (reason) => log('unhandledRejection:', reason));
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    log('received ' + signal);
    gracefulExit(0);
  });
}

function boot() {
  const isWebMode = process.argv.includes('--web-mode') || process.env.VISIONFLOW_WEB_MODE === '1';
  const userDataDir = path.join(
    os.homedir(),
    '.config',
    isWebMode ? 'VisionFlow-Web' : 'VisionFlow'
  );
  try {
    fs.mkdirSync(userDataDir, { recursive: true });
    app.setPath('userData', userDataDir);
  } catch {}
  app.setName(isWebMode ? 'VisionFlow-Web' : 'VisionFlow');

  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    console.log((isWebMode ? 'VisionFlow Webapp' : APP_NAME) + ' is already running.');
    app.exit(0);
    return;
  }

  app.on('second-instance', () => {
    log('second instance launched');
    if (!state.isWebMode && state.mainWindow) {
      if (state.mainWindow.isMinimized()) state.mainWindow.restore();
      state.mainWindow.show();
      state.mainWindow.focus();
    } else {
      openInBrowser();
    }
  });

  app.on('window-all-closed', () => {
    // Keep running in Linux Mint Cinnamon system tray when windows are closed
    if (state.tray) {
      return;
    }
    if (!state.shuttingDown) {
      gracefulExit(0);
    }
  });

  app.on('before-quit', () => {
    state.shuttingDown = true;
  });

  app.whenReady().then(start).catch((err) => {
    fatal('Unexpected startup error: ' + (err && err.message ? err.message : String(err)));
  });
}

boot();
