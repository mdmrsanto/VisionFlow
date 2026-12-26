'use strict';

/**
 * VisionFlow static UI server.
 *
 * Serves the built Vite bundle on 127.0.0.1 only. No external dependencies -
 * only Node.js built-ins, so the packaged AppImage needs nothing installed.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const child_process = require('child_process');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.bmp': 'image/bmp',
  '.tiff': 'image/tiff',
  '.apng': 'image/apng',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

const MEDIA_EXTS = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg',
  '.bmp', '.avif', '.ico', '.tiff', '.apng', '.mp4', '.webm'
]);

const HEALTH_PATH = '/api/health';
const SCAN_PATH = '/api/scan';
const MEDIA_PATH = '/api/media';
const DB_PATH = '/api/db';
const THUMBNAIL_PATH = '/api/thumbnail';
const THUMBNAIL_PREWARM_PATH = '/api/thumbnails/prewarm';

function getDbDir() {
  const dir = process.env.VISIONFLOW_DATA_DIR || path.join(os.homedir(), '.config', 'VisionFlow');
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {}
  return dir;
}

function getDbFilePath() {
  return path.join(getDbDir(), 'database.json');
}

function getThumbnailsDir() {
  const dir = path.join(getDbDir(), 'thumbnails');
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {}
  return dir;
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(body);
}

function sendText(res, statusCode, text) {
  res.writeHead(statusCode, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(text);
}

function normalizeUserPath(p) {
  if (!p || typeof p !== 'string') return '';
  const trimmed = p.trim();
  if (trimmed.startsWith('~')) {
    return path.join(os.homedir(), trimmed.slice(1));
  }
  return path.resolve(trimmed);
}

async function scanDirectoryRecursively(baseDir, relativePrefix = '', results = [], subfolders = new Set()) {
  let entries;
  try {
    entries = await fs.promises.readdir(baseDir, { withFileTypes: true });
  } catch (err) {
    return;
  }

  for (const entry of entries) {
    // Skip hidden files/directories and common system folders
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;

    const fullPath = path.join(baseDir, entry.name);
    const relPath = relativePrefix ? path.join(relativePrefix, entry.name) : entry.name;

    if (entry.isDirectory()) {
      subfolders.add(relPath);
      await scanDirectoryRecursively(fullPath, relPath, results, subfolders);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (MEDIA_EXTS.has(ext)) {
        try {
          const stat = await fs.promises.stat(fullPath);
          const subfolder = relativePrefix || 'Root';
          results.push({
            name: entry.name,
            fullPath,
            relativePath: relPath,
            subfolder,
            size: stat.size,
            mtime: stat.mtimeMs,
            format: ext.replace(/^\./, ''),
          });
        } catch {
          /* ignore unreadable file */
        }
      }
    }
  }
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 5 * 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function contentTypeFor(filePath) {
  return MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

function withinRoot(rootDir, filePath) {
  const root = rootDir.endsWith(path.sep) ? rootDir : rootDir + path.sep;
  return filePath === rootDir || filePath.startsWith(root);
}

function readFileSafe(filePath) {
  return new Promise((resolve) => {
    fs.readFile(filePath, (err, data) => resolve(err ? null : data));
  });
}

/**
 * Creates the HTTP server. Options:
 *   rootDir      absolute directory of the built UI
 *   getPort      () => listening port (used by /api/health)
 *   getVersion   () => app version (used by /api/health)
 *   log          (message) => void
 */
function createAppServer({ rootDir, getPort, getVersion, nativeImage, log = () => {} }) {
  const indexPath = path.join(rootDir, 'index.html');
  const assetsDir = path.join(rootDir, 'assets');

  const prewarmQueue = [];
  let isPrewarming = false;

  function getThumbnailHashKey(targetPath, stat, targetSize = 360) {
    return crypto
      .createHash('md5')
      .update(`${targetPath}_${stat.mtimeMs}_${stat.size}_${targetSize}`)
      .digest('hex');
  }

  function getThumbnailCachePath(hashKey) {
    return path.join(getThumbnailsDir(), `${hashKey}.jpg`);
  }

  async function ensureThumbnailCached(targetPath, stat, targetSize = 360) {
    const hashKey = getThumbnailHashKey(targetPath, stat, targetSize);
    const cachedThumbPath = getThumbnailCachePath(hashKey);

    try {
      const s = await fs.promises.stat(cachedThumbPath);
      if (s.isFile() && s.size > 0) {
        return { cached: true, path: cachedThumbPath, hashKey, size: s.size };
      }
    } catch {}

    if (!nativeImage) return null;

    try {
      const img = nativeImage.createFromPath(targetPath);
      if (img.isEmpty()) return null;
      const size = img.getSize();
      let newW = targetSize;
      let newH = Math.round((size.height / size.width) * targetSize);
      if (size.height > size.width) {
        newH = targetSize;
        newW = Math.round((size.width / size.height) * targetSize);
      }
      const resized = img.resize({ width: newW, height: newH, quality: 'better' });
      const jpegBuf = resized.toJPEG(82);
      await fs.promises.writeFile(cachedThumbPath, jpegBuf);
      return { cached: false, path: cachedThumbPath, hashKey, size: jpegBuf.length, buffer: jpegBuf };
    } catch (err) {
      log('thumbnail creation error: ' + (err && err.message));
      return null;
    }
  }

  function enqueueThumbnailPrewarm(files, targetSize = 360) {
    for (const f of files) {
      if (!f) continue;
      const fullPath = f.fullPath || (typeof f === 'string' ? normalizeUserPath(f) : null);
      if (!fullPath) continue;
      prewarmQueue.push({ fullPath, mtime: f.mtime, size: f.size, targetSize });
    }
    processNextPrewarmSlice();
  }

  function processNextPrewarmSlice() {
    if (isPrewarming || prewarmQueue.length === 0) return;
    isPrewarming = true;

    setImmediate(async () => {
      const BATCH_SIZE = 16;
      const slice = prewarmQueue.splice(0, BATCH_SIZE);

      for (const item of slice) {
        try {
          let stat = { mtimeMs: item.mtime || 0, size: item.size || 0 };
          if (!stat.size || !stat.mtimeMs) {
            const s = await fs.promises.stat(item.fullPath);
            stat = { mtimeMs: s.mtimeMs, size: s.size };
          }
          await ensureThumbnailCached(item.fullPath, stat, item.targetSize || 360);
        } catch {}
      }

      isPrewarming = false;
      if (prewarmQueue.length > 0) {
        processNextPrewarmSlice();
      }
    });
  }

  const server = http.createServer(async (req, res) => {
    const startedAt = Date.now();
    res.setHeader('X-Content-Type-Options', 'nosniff');

    // CORS preflight support
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Range',
        'Access-Control-Max-Age': '86400',
      });
      res.end();
      return;
    }

    let parsedUrl;
    let pathname;
    try {
      parsedUrl = new URL(req.url || '/', 'http://127.0.0.1');
      pathname = decodeURIComponent(parsedUrl.pathname);
    } catch {
      sendText(res, 400, 'Bad Request');
      return;
    }

    if (pathname.includes('\0')) {
      sendText(res, 400, 'Bad Request');
      return;
    }

    if (pathname === HEALTH_PATH) {
      sendJson(res, 200, {
        app: 'VisionFlow',
        status: 'ok',
        version: getVersion ? getVersion() : null,
        port: getPort ? getPort() : null,
        pid: process.pid,
        uptimeSeconds: Math.round(process.uptime()),
        url: `http://127.0.0.1:${getPort ? getPort() : ''}`,
      });
      return;
    }

    if (pathname === SCAN_PATH) {
      let pathsToScan = [];
      if (req.method === 'POST') {
        try {
          const body = await readRequestBody(req);
          const parsed = JSON.parse(body || '{}');
          if (Array.isArray(parsed.paths)) {
            pathsToScan = parsed.paths;
          } else if (typeof parsed.path === 'string') {
            pathsToScan = [parsed.path];
          }
        } catch (err) {
          sendJson(res, 400, { error: 'Invalid JSON payload' });
          return;
        }
      } else if (req.method === 'GET') {
        const queryPath = parsedUrl.searchParams.get('path');
        if (queryPath) pathsToScan = [queryPath];
      } else {
        res.setHeader('Allow', 'GET, POST, OPTIONS');
        sendText(res, 405, 'Method Not Allowed');
        return;
      }

      if (pathsToScan.length === 0) {
        sendJson(res, 400, { error: 'No paths provided to scan' });
        return;
      }

      const allFiles = [];
      const allSubfolders = new Set();

      for (const p of pathsToScan) {
        const resolvedPath = normalizeUserPath(p);
        if (!fs.existsSync(resolvedPath)) continue;
        await scanDirectoryRecursively(resolvedPath, '', allFiles, allSubfolders);
      }

      // Auto-prewarm thumbnails in background without delaying scan response
      if (allFiles.length > 0) {
        enqueueThumbnailPrewarm(allFiles);
      }

      sendJson(res, 200, {
        status: 'ok',
        files: allFiles,
        subfolders: Array.from(allSubfolders).sort(),
        totalFiles: allFiles.length,
      });
      return;
    }

    // =========================================================================
    // Background Thumbnail Pre-warming API (/api/thumbnails/prewarm)
    // =========================================================================
    if (pathname === THUMBNAIL_PREWARM_PATH) {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST, OPTIONS');
        sendText(res, 405, 'Method Not Allowed');
        return;
      }
      try {
        const body = await readRequestBody(req);
        const parsed = JSON.parse(body || '{}');
        let filesToWarm = [];
        if (Array.isArray(parsed.files)) {
          filesToWarm = parsed.files;
        } else if (Array.isArray(parsed.paths)) {
          filesToWarm = parsed.paths.map((p) => ({ fullPath: normalizeUserPath(p) }));
        }
        if (filesToWarm.length > 0) {
          enqueueThumbnailPrewarm(filesToWarm, parsed.size || 360);
        }
        sendJson(res, 200, { status: 'ok', queued: filesToWarm.length });
      } catch (err) {
        sendJson(res, 400, { error: 'Invalid payload' });
      }
      return;
    }

    // =========================================================================
    // Shared Unified Local Database API (/api/db)
    // =========================================================================
    if (pathname === DB_PATH) {
      function normalizePaths(paths) {
        return (paths || []).map((p) => String(p).trim().replace(/\/+$/, '').toLowerCase()).sort();
      }

      function arePathsEqual(a, b) {
        const normA = normalizePaths(a);
        const normB = normalizePaths(b);
        if (normA.length !== normB.length) return false;
        return normA.every((p, idx) => p === normB[idx]);
      }

      function deduplicateVaults(vaults, images = []) {
        const idMapping = {};
        const canonicalVaults = [];

        const imageCounts = {};
        for (const img of images) {
          if (img && img.vaultId) {
            imageCounts[img.vaultId] = (imageCounts[img.vaultId] || 0) + 1;
          }
        }

        for (const vault of vaults) {
          if (!vault || !vault.id) continue;
          const match = canonicalVaults.find((c) =>
            arePathsEqual(c.folderPaths, vault.folderPaths) ||
            (c.name && vault.name &&
             c.name.trim().toLowerCase() === vault.name.trim().toLowerCase() &&
             (c.folderPaths || []).some((cp) =>
               (vault.folderPaths || []).some((vp) => String(cp).toLowerCase() === String(vp).toLowerCase())
             ))
          );

          if (!match) {
            canonicalVaults.push({ ...vault });
          } else {
            const matchScore = (imageCounts[match.id] || 0) + (match.pin ? 100000 : 0) + (match.lastSynced > 0 ? 1000 : 0);
            const currentScore = (imageCounts[vault.id] || 0) + (vault.pin ? 100000 : 0) + (vault.lastSynced > 0 ? 1000 : 0);

            let canonical = match;
            let deprecated = vault;

            if (currentScore > matchScore) {
              const idx = canonicalVaults.indexOf(match);
              canonicalVaults[idx] = { ...vault };
              canonical = vault;
              deprecated = match;
            }

            if (!canonical.description && deprecated.description) {
              canonical.description = deprecated.description;
            }
            if (!canonical.pin && deprecated.pin) {
              canonical.pin = deprecated.pin;
              canonical.pinSalt = deprecated.pinSalt;
              canonical.pinHint = deprecated.pinHint;
            }
            canonical.itemCount = Math.max(canonical.itemCount || 0, deprecated.itemCount || 0, imageCounts[canonical.id] || 0);

            idMapping[deprecated.id] = canonical.id;
            log(`[Server DB Dedup] Consolidated vault "${deprecated.name}" (${deprecated.id}) -> "${canonical.name}" (${canonical.id})`);
          }
        }

        return { canonicalVaults, idMapping };
      }

      function cleanAndDeduplicateDatabase(db) {
        if (!db || typeof db !== 'object') return { cleaned: db, changed: false };
        const rawVaults = Array.isArray(db.vaults) ? db.vaults : [];
        const rawImages = Array.isArray(db.images) ? db.images : [];

        const { canonicalVaults, idMapping } = deduplicateVaults(rawVaults, rawImages);

        let changed = Object.keys(idMapping).length > 0 || canonicalVaults.length !== rawVaults.length;

        let activeVaultId = db.activeVaultId;
        if (activeVaultId && idMapping[activeVaultId]) {
          activeVaultId = idMapping[activeVaultId];
          changed = true;
        }

        let cleanedImages = rawImages;
        if (changed || rawImages.length > 0) {
          const imgMap = new Map();
          const getKey = (img) => {
            const vId = (img.vaultId && idMapping[img.vaultId]) ? idMapping[img.vaultId] : img.vaultId;
            if (vId && img.relativePath) {
              return `vault:${vId}:${img.relativePath.toLowerCase()}`;
            }
            return img.src || img.id;
          };

          for (const img of rawImages) {
            if (!img) continue;
            const key = getKey(img);
            const remappedVaultId = (img.vaultId && idMapping[img.vaultId]) ? idMapping[img.vaultId] : img.vaultId;
            if (!imgMap.has(key)) {
              imgMap.set(key, remappedVaultId !== img.vaultId ? { ...img, vaultId: remappedVaultId } : img);
            }
          }
          cleanedImages = Array.from(imgMap.values());
          if (cleanedImages.length !== rawImages.length) {
            changed = true;
          }
        }

        return {
          cleaned: {
            ...db,
            vaults: canonicalVaults,
            activeVaultId,
            images: cleanedImages,
          },
          changed,
        };
      }

      if (req.method === 'GET') {
        const dbFile = getDbFilePath();
        try {
          if (!fs.existsSync(dbFile)) {
            sendJson(res, 200, { status: 'ok', data: null });
            return;
          }
          const content = await fs.promises.readFile(dbFile, 'utf8');
          const data = JSON.parse(content);
          const { cleaned, changed } = cleanAndDeduplicateDatabase(data);
          if (changed) {
            const tmpFile = dbFile + '.' + Date.now() + '.tmp';
            await fs.promises.writeFile(tmpFile, JSON.stringify(cleaned, null, 2), 'utf8');
            await fs.promises.rename(tmpFile, dbFile);
            log(`[Server DB] Self-healed database: ${data.vaults?.length || 0} -> ${cleaned.vaults.length} vaults, ${data.images?.length || 0} -> ${cleaned.images.length} images`);
          }
          sendJson(res, 200, { status: 'ok', data: cleaned });
        } catch (err) {
          log('Error reading shared database: ' + (err && err.message));
          sendJson(res, 500, { status: 'error', error: err && err.message });
        }
        return;
      }

      if (req.method === 'POST') {
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
          if (body.length > 500 * 1024 * 1024) {
            req.destroy();
          }
        });
        req.on('end', async () => {
          try {
            const updates = JSON.parse(body || '{}');
            const dbFile = getDbFilePath();
            let currentData = {};
            if (fs.existsSync(dbFile)) {
              try {
                currentData = JSON.parse(await fs.promises.readFile(dbFile, 'utf8'));
              } catch {}
            }

            // Safe merge of vaults (merge by ID so no client wipes another client's vaults)
            let mergedVaults = currentData.vaults || [];
            if (Array.isArray(updates.vaults)) {
              const vaultMap = new Map();
              mergedVaults.forEach((v) => vaultMap.set(v.id, v));
              updates.vaults.forEach((v) => {
                const existing = vaultMap.get(v.id) || {};
                vaultMap.set(v.id, { ...existing, ...v });
              });
              mergedVaults = Array.from(vaultMap.values());
            }

            // Safe merge of images
            let mergedImages = currentData.images || [];
            if (Array.isArray(updates.images)) {
              const imgMap = new Map();
              const getKey = (img) => {
                if (img.vaultId && img.relativePath) {
                  return `vault:${img.vaultId}:${img.relativePath.toLowerCase()}`;
                }
                return img.src || img.id;
              };
              mergedImages.forEach((img) => imgMap.set(getKey(img), img));
              updates.images.forEach((img) => {
                const key = getKey(img);
                imgMap.set(key, { ...(imgMap.get(key) || {}), ...img });
              });
              mergedImages = Array.from(imgMap.values());
            }

            const merged = {
              ...currentData,
              ...updates,
              vaults: mergedVaults,
              images: mergedImages,
              updatedAt: Date.now(),
            };

            const { cleaned } = cleanAndDeduplicateDatabase(merged);
            cleaned.updatedAt = Date.now();

            const tmpFile = dbFile + '.' + Date.now() + '.tmp';
            await fs.promises.writeFile(tmpFile, JSON.stringify(cleaned, null, 2), 'utf8');
            await fs.promises.rename(tmpFile, dbFile);
            sendJson(res, 200, { status: 'ok', updatedAt: cleaned.updatedAt });
          } catch (err) {
            log('Error saving shared database: ' + (err && err.message));
            sendJson(res, 500, { status: 'error', error: err && err.message });
          }
        });
        return;
      }

      sendText(res, 405, 'Method Not Allowed');
      return;
    }

    // =========================================================================
    // High-Performance Thumbnail Generation & Disk-Caching (/api/thumbnail)
    // =========================================================================
    if (pathname === THUMBNAIL_PATH) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.setHeader('Allow', 'GET, HEAD, OPTIONS');
        sendText(res, 405, 'Method Not Allowed');
        return;
      }

      const rawPath = parsedUrl.searchParams.get('path');
      const sizeParam = parseInt(parsedUrl.searchParams.get('size') || '360', 10);
      const targetSize = Math.min(800, Math.max(120, isNaN(sizeParam) ? 360 : sizeParam));

      if (!rawPath) {
        sendText(res, 400, 'Missing path parameter');
        return;
      }

      const targetPath = normalizeUserPath(rawPath);
      let stat;
      try {
        stat = await fs.promises.stat(targetPath);
        if (!stat.isFile()) {
          sendText(res, 404, 'Not a file');
          return;
        }
      } catch {
        sendText(res, 404, 'File not found');
        return;
      }

      const ext = path.extname(targetPath).toLowerCase();
      if (!MEDIA_EXTS.has(ext)) {
        sendText(res, 400, 'Unsupported media format');
        return;
      }

      // Fast thumbnail retrieval via cache or C++ nativeImage generation
      const thumb = await ensureThumbnailCached(targetPath, stat, targetSize);
      if (thumb) {
        const etag = `"${thumb.hashKey}"`;
        if (req.headers['if-none-match'] === etag) {
          res.writeHead(304, {
            'ETag': etag,
            'Cache-Control': 'public, max-age=604800, immutable',
            'Access-Control-Allow-Origin': '*',
          });
          res.end();
          return;
        }

        res.writeHead(200, {
          'Content-Length': thumb.size,
          'Content-Type': 'image/jpeg',
          'ETag': etag,
          'Cache-Control': 'public, max-age=604800, immutable',
          'Access-Control-Allow-Origin': '*',
        });
        if (req.method === 'HEAD') {
          res.end();
        } else if (thumb.buffer) {
          res.end(thumb.buffer);
        } else {
          fs.createReadStream(thumb.path, { highWaterMark: 64 * 1024 }).pipe(res);
        }
        return;
      }

      // Fallback: stream original file
      const mimeType = contentTypeFor(targetPath);
      res.writeHead(200, {
        'Content-Length': stat.size,
        'Content-Type': mimeType,
        'Cache-Control': 'public, max-age=86400',
        'Access-Control-Allow-Origin': '*',
      });
      if (req.method === 'HEAD') {
        res.end();
      } else {
        fs.createReadStream(targetPath, { highWaterMark: 64 * 1024 }).pipe(res);
      }
      return;
    }

    // =========================================================================
    // Full-Resolution Media Streaming (/api/media)
    // =========================================================================
    if (pathname === MEDIA_PATH) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.setHeader('Allow', 'GET, HEAD, OPTIONS');
        sendText(res, 405, 'Method Not Allowed');
        return;
      }

      const rawPath = parsedUrl.searchParams.get('path');
      if (!rawPath) {
        sendText(res, 400, 'Missing path parameter');
        return;
      }

      const targetPath = normalizeUserPath(rawPath);
      let stat;
      try {
        stat = await fs.promises.stat(targetPath);
        if (!stat.isFile()) {
          sendText(res, 404, 'Not a file');
          return;
        }
      } catch {
        sendText(res, 404, 'File not found');
        return;
      }

      const mimeType = contentTypeFor(targetPath);
      const etag = `"${stat.mtimeMs.toString(36)}-${stat.size.toString(36)}"`;

      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304, {
          'ETag': etag,
          'Cache-Control': 'public, max-age=604800, immutable',
          'Access-Control-Allow-Origin': '*',
        });
        res.end();
        return;
      }

      const range = req.headers.range;
      if (range) {
        const parts = range.replace(/bytes=/, '').split('-');
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
        const chunksize = end - start + 1;
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': chunksize,
          'Content-Type': mimeType,
          'ETag': etag,
          'Access-Control-Allow-Origin': '*',
        });
        if (req.method === 'HEAD') {
          res.end();
        } else {
          fs.createReadStream(targetPath, { start, end, highWaterMark: 64 * 1024 }).pipe(res);
        }
        return;
      }

      res.writeHead(200, {
        'Content-Length': stat.size,
        'Content-Type': mimeType,
        'Accept-Ranges': 'bytes',
        'ETag': etag,
        'Cache-Control': 'public, max-age=604800, immutable',
        'Access-Control-Allow-Origin': '*',
      });
      if (req.method === 'HEAD') {
        res.end();
      } else {
        fs.createReadStream(targetPath, { highWaterMark: 64 * 1024 }).pipe(res);
      }
      return;
    }

    // =========================================================================
    // Local Filesystem Operations API (Universal File Manager)
    // =========================================================================

    if (pathname === '/api/fs/rename') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST, OPTIONS');
        sendText(res, 405, 'Method Not Allowed');
        return;
      }
      try {
        const body = await readRequestBody(req);
        const { oldPath, newPath } = JSON.parse(body || '{}');
        if (!oldPath || !newPath) {
          sendJson(res, 400, { error: 'Both oldPath and newPath are required' });
          return;
        }
        const resolvedOld = normalizeUserPath(oldPath);
        const resolvedNew = normalizeUserPath(newPath);
        if (!fs.existsSync(resolvedOld)) {
          sendJson(res, 404, { error: 'Source file or directory does not exist' });
          return;
        }
        const targetParent = path.dirname(resolvedNew);
        if (!fs.existsSync(targetParent)) {
          await fs.promises.mkdir(targetParent, { recursive: true });
        }
        await fs.promises.rename(resolvedOld, resolvedNew);
        sendJson(res, 200, { status: 'ok', oldPath: resolvedOld, newPath: resolvedNew });
      } catch (err) {
        sendJson(res, 500, { error: err.message || 'Rename failed' });
      }
      return;
    }

    if (pathname === '/api/fs/move') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST, OPTIONS');
        sendText(res, 405, 'Method Not Allowed');
        return;
      }
      try {
        const body = await readRequestBody(req);
        const { paths: sourcePaths, destinationFolder } = JSON.parse(body || '{}');
        if (!Array.isArray(sourcePaths) || !destinationFolder) {
          sendJson(res, 400, { error: 'paths array and destinationFolder are required' });
          return;
        }
        const resolvedDest = normalizeUserPath(destinationFolder);
        if (!fs.existsSync(resolvedDest)) {
          await fs.promises.mkdir(resolvedDest, { recursive: true });
        }
        const moved = [];
        for (const p of sourcePaths) {
          const resolvedSource = normalizeUserPath(p);
          if (fs.existsSync(resolvedSource)) {
            const fileName = path.basename(resolvedSource);
            const targetFile = path.join(resolvedDest, fileName);
            await fs.promises.rename(resolvedSource, targetFile);
            moved.push({ from: resolvedSource, to: targetFile });
          }
        }
        sendJson(res, 200, { status: 'ok', moved, destinationFolder: resolvedDest });
      } catch (err) {
        sendJson(res, 500, { error: err.message || 'Move failed' });
      }
      return;
    }

    if (pathname === '/api/fs/mkdir') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST, OPTIONS');
        sendText(res, 405, 'Method Not Allowed');
        return;
      }
      try {
        const body = await readRequestBody(req);
        const { parentPath, folderName } = JSON.parse(body || '{}');
        if (!parentPath || !folderName) {
          sendJson(res, 400, { error: 'parentPath and folderName are required' });
          return;
        }
        const resolvedParent = normalizeUserPath(parentPath);
        const cleanName = folderName.trim().replace(/[/\\]+/g, '-');
        const targetDir = path.join(resolvedParent, cleanName);
        await fs.promises.mkdir(targetDir, { recursive: true });
        sendJson(res, 200, { status: 'ok', folderPath: targetDir, name: cleanName });
      } catch (err) {
        sendJson(res, 500, { error: err.message || 'Create directory failed' });
      }
      return;
    }

    if (pathname === '/api/fs/delete') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST, OPTIONS');
        sendText(res, 405, 'Method Not Allowed');
        return;
      }
      try {
        const body = await readRequestBody(req);
        const { paths: targetPaths } = JSON.parse(body || '{}');
        if (!Array.isArray(targetPaths)) {
          sendJson(res, 400, { error: 'paths array is required' });
          return;
        }
        const deleted = [];
        for (const p of targetPaths) {
          const resolved = normalizeUserPath(p);
          if (fs.existsSync(resolved)) {
            const stat = await fs.promises.stat(resolved);
            if (stat.isDirectory()) {
              await fs.promises.rm(resolved, { recursive: true, force: true });
            } else {
              await fs.promises.unlink(resolved);
            }
            deleted.push(resolved);
          }
        }
        sendJson(res, 200, { status: 'ok', deleted });
      } catch (err) {
        sendJson(res, 500, { error: err.message || 'Delete failed' });
      }
      return;
    }

    if (pathname === '/api/fs/reveal') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST, OPTIONS');
        sendText(res, 405, 'Method Not Allowed');
        return;
      }
      try {
        const body = await readRequestBody(req);
        const { path: targetPath } = JSON.parse(body || '{}');
        if (!targetPath) {
          sendJson(res, 400, { error: 'path is required' });
          return;
        }
        const resolved = normalizeUserPath(targetPath);
        let openTarget = resolved;
        if (fs.existsSync(resolved)) {
          const stat = await fs.promises.stat(resolved);
          if (stat.isFile()) {
            openTarget = path.dirname(resolved);
          }
        }
        const platform = process.platform;
        let cmd = 'xdg-open';
        let args = [openTarget];
        if (platform === 'darwin') {
          cmd = 'open';
        } else if (platform === 'win32') {
          cmd = 'explorer.exe';
          args = [openTarget];
        }
        const child = child_process.spawn(cmd, args, { detached: true, stdio: 'ignore' });
        child.on('error', () => {});
        child.unref();
        sendJson(res, 200, { status: 'ok', target: openTarget });
      } catch (err) {
        sendJson(res, 500, { error: err.message || 'Reveal failed' });
      }
      return;
    }

    // Only GET/HEAD are allowed for static UI files
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      sendText(res, 405, 'Method Not Allowed');
      return;
    }

    if (pathname.includes('\0')) {
      sendText(res, 400, 'Bad Request');
      return;
    }

    const isAssetRequest = pathname.startsWith('/assets/');
    let filePath = path.resolve(rootDir, '.' + pathname);
    if (!withinRoot(rootDir, filePath)) {
      sendText(res, 403, 'Forbidden');
      return;
    }

    // SPA fallback: extension-less routes get index.html, but missing asset
    // files must be a real 404 so a broken build is visible in the console.
    if (pathname === '/' || (!path.extname(pathname) && !isAssetRequest)) {
      filePath = indexPath;
    }

    let data = await readFileSafe(filePath);
    if (!data && isAssetRequest) {
      sendText(res, 404, 'Not Found');
      log(`404 ${req.method} ${pathname}`);
      return;
    }
    if (!data) {
      data = await readFileSafe(indexPath);
      if (!data) {
        sendText(res, 500, 'VisionFlow UI bundle is missing (dist/index.html not found).');
        log('500 UI bundle missing at ' + indexPath);
        return;
      }
      filePath = indexPath;
    }

    const isIndex = filePath === indexPath;
    res.writeHead(200, {
      'Content-Type': contentTypeFor(filePath),
      'Content-Length': data.length,
      'Cache-Control': isIndex ? 'no-store' : 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    if (req.method === 'HEAD') {
      res.end();
    } else {
      res.end(data);
    }
    log(`${res.statusCode} ${req.method} ${pathname} ${data.length}B ${Date.now() - startedAt}ms`);
  });

  server.on('clientError', (err, socket) => {
    try {
      if (socket.writable) {
        socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
      }
    } catch {
      /* ignore */
    }
  });

  return server;
}

/**
 * Binds the server with retries. If allowFallbackPort is true and the port is in use,
 * it dynamically scans subsequent ports (e.g. 3031, 3032...) to support running both
 * the webapp and native desktop app concurrently without clashing.
 */
function listenWithRetry(server, initialPort, options = {}) {
  const {
    host = '127.0.0.1',
    attempts = 40,
    allowFallbackPort = false,
    maxPortScan = 20,
    delayMs = 250,
    log = () => {},
  } = options;

  return new Promise((resolve, reject) => {
    let attempt = 0;
    let currentPort = initialPort;

    const tryListen = () => {
      const onError = (err) => {
        if (err && err.code === 'EADDRINUSE') {
          attempt += 1;
          if (allowFallbackPort && attempt >= 3) {
            const nextPort = currentPort + 1;
            if (nextPort - initialPort <= maxPortScan) {
              log(`port ${currentPort} occupied, dynamically scanning next port ${nextPort}...`);
              currentPort = nextPort;
              attempt = 0;
              server.removeListener('error', onError);
              setTimeout(tryListen, 50);
              return;
            }
          }
          if (attempt < attempts) {
            log(`port ${currentPort} busy (attempt ${attempt}/${attempts}), retrying in ${delayMs}ms`);
            setTimeout(tryListen, delayMs);
            return;
          }
        }
        server.removeListener('error', onError);
        reject(err);
      };

      server.once('error', onError);
      server.listen(currentPort, host, () => {
        server.removeListener('error', onError);
        const addr = server.address();
        resolve({
          port: typeof addr === 'object' && addr ? addr.port : currentPort,
          host,
        });
      });
    };

    tryListen();
  });
}

/** Closes the server and destroys keep-alive sockets so exit never hangs. */
function closeServer(server, timeoutMs = 800) {
  return new Promise((resolve) => {
    if (!server) return resolve();
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    if (typeof timer.unref === 'function') timer.unref();
    try {
      server.close(() => {
        clearTimeout(timer);
        finish();
      });
      if (typeof server.closeAllConnections === 'function') {
        server.closeAllConnections();
      }
      if (typeof server.closeIdleConnections === 'function') {
        server.closeIdleConnections();
      }
    } catch {
      clearTimeout(timer);
      finish();
    }
  });
}

module.exports = { createAppServer, listenWithRetry, closeServer, HEALTH_PATH, SCAN_PATH, MEDIA_PATH };
