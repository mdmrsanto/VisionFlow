'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');

const releaseDir = path.join(__dirname, '..', 'release');
const downloadsDir = path.join(os.homedir(), 'Downloads');
const targetFileName = 'VisionFlow-x86_64.AppImage';

if (!fs.existsSync(releaseDir)) {
  console.error('[VisionFlow Copy] Release directory does not exist:', releaseDir);
  process.exit(1);
}

const files = fs.readdirSync(releaseDir);
const appImages = files
  .filter((f) => f.endsWith('.AppImage'))
  .map((f) => ({
    name: f,
    mtime: fs.statSync(path.join(releaseDir, f)).mtimeMs,
  }))
  .sort((a, b) => b.mtime - a.mtime)
  .map((x) => x.name);

if (appImages.length === 0) {
  console.warn('[VisionFlow Copy] No .AppImage found in release directory.');
  process.exit(0);
}

fs.mkdirSync(downloadsDir, { recursive: true });

// Clean up any older versioned AppImages in Downloads to keep it clean
try {
  const existingInDownloads = fs.readdirSync(downloadsDir);
  for (const f of existingInDownloads) {
    if (/^VisionFlow-.*\.AppImage$/i.test(f) && f !== targetFileName) {
      console.log(`[VisionFlow Copy] Cleaning previous versioned file: ${f}`);
      fs.unlinkSync(path.join(downloadsDir, f));
    }
  }
} catch {
  /* ignore */
}

// Pick the latest built AppImage from release
const latestAppImage = appImages[0];
const src = path.join(releaseDir, latestAppImage);
const dest = path.join(downloadsDir, targetFileName);

console.log(`[VisionFlow Copy] Copying ${latestAppImage} -> ~/Downloads/${targetFileName}...`);
fs.copyFileSync(src, dest);
fs.chmodSync(dest, 0o755);

const stat = fs.statSync(dest);
const sizeMb = (stat.size / (1024 * 1024)).toFixed(2);
console.log(`[VisionFlow Copy] Successfully copied: ${dest} (${sizeMb} MB, executable)`);

// Also copy directly to user's launcher directory ~/AppImages/visionflow.appimage if it exists
const appImagesDir = path.join(os.homedir(), 'AppImages');
if (fs.existsSync(appImagesDir)) {
  const launcherDest = path.join(appImagesDir, 'visionflow.appimage');
  console.log(`[VisionFlow Copy] Copying ${latestAppImage} -> ${launcherDest}...`);
  fs.copyFileSync(src, launcherDest);
  fs.chmodSync(launcherDest, 0o755);
  console.log(`[VisionFlow Copy] Successfully updated launcher: ${launcherDest}`);
}
