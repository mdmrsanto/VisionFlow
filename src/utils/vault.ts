import { ImageFormat, ImageItem, Vault } from '../types';
import { computeMultiHash } from './hash';
import { scheduleDatabaseSave } from './dbSync';

const STORAGE_KEYS = {
  VAULTS: 'uiv_vaults_v3',
  ACTIVE_VAULT: 'uiv_active_vault_v3',
};

/** Create a vault: a vault cannot exist with zero folder paths. */
export function createVault(name: string, folderPaths: string[], extra?: Partial<Vault>): Vault {
  const paths = folderPaths.map((p) => p.trim()).filter(Boolean);
  if (paths.length === 0) {
    throw new Error('A vault must have at least one folder path.');
  }
  return {
    id: `vault-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: name.trim() || paths[0].split('/').filter(Boolean).pop() || 'New Vault',
    folderPaths: paths,
    lastSynced: 0,
    itemCount: 0,
    subfolders: [],
    createdAt: Date.now(),
    ...extra,
  };
}

export function normalizeHomePath(p: string): string {
  return p.trim();
}

export function isValidVaultPath(p: string): boolean {
  const trimmed = p.trim();
  return trimmed.startsWith('/') || trimmed === '~' || trimmed.startsWith('~/');
}

export const DEFAULT_VAULTS: Vault[] = [
  {
    id: 'vault-my-picture',
    name: 'my picture',
    folderPaths: ['~/Pictures'],
    lastSynced: 0,
    itemCount: 0,
    subfolders: [],
    createdAt: Date.now(),
    isDefault: true,
    description: 'Default vault pointing at your Pictures folder',
  },
];

/** Migration: v2 vaults (single rootPath) -> v3 (folderPaths[]). */
function migrateVault(v: any): Vault | null {
  if (!v || typeof v !== 'object') return null;
  const paths: string[] = Array.isArray(v.folderPaths)
    ? v.folderPaths.filter(Boolean)
    : v.rootPath
    ? [v.rootPath]
    : [];
  if (paths.length === 0) return null; // a vault cannot have 0 paths
  const rawName = String(v.name || 'my picture');
  const normalizedName = /^my\s*pictures?$/i.test(rawName.trim()) ? 'my picture' : rawName;
  return {
    id: String(v.id || `vault-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
    name: normalizedName,
    folderPaths: paths,
    lastSynced: Number(v.lastSynced) || 0,
    itemCount: Number(v.itemCount) || 0,
    subfolders: Array.isArray(v.subfolders) ? v.subfolders : [],
    createdAt: Number(v.createdAt) || Date.now(),
    isDefault: Boolean(v.isDefault),
    description: v.description || undefined,
    pin: v.pin || null,
    pinSalt: v.pinSalt || null,
    pinHint: v.pinHint || null,
  };
}

function normalizePaths(paths: string[]): string[] {
  return (paths || []).map((p) => p.trim().replace(/\/+$/, '').toLowerCase()).sort();
}

function arePathsEqual(a: string[], b: string[]): boolean {
  const normA = normalizePaths(a);
  const normB = normalizePaths(b);
  if (normA.length !== normB.length) return false;
  return normA.every((p, idx) => p === normB[idx]);
}

/**
 * Deduplicates vaults by matching normalized folder paths or normalized name & path overlap.
 * Keeps the canonical survivor with highest itemCount, active PIN, and recency.
 * Returns canonical vaults and a remapping table for deprecated vault IDs.
 */
export function deduplicateVaults(
  vaults: Vault[],
  images: ImageItem[] = []
): { canonicalVaults: Vault[]; idMapping: Record<string, string> } {
  const idMapping: Record<string, string> = {};
  const canonicalVaults: Vault[] = [];

  const imageCounts: Record<string, number> = {};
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
         (vault.folderPaths || []).some((vp) => cp.toLowerCase() === vp.toLowerCase())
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
    }
  }

  return { canonicalVaults, idMapping };
}

export function loadVaults(): Vault[] {
  let loaded: Vault[] = [];
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.VAULTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const migrated = parsed.map(migrateVault).filter(Boolean) as Vault[];
        if (migrated.length > 0) {
          loaded = migrated;
        }
      }
    }
    // Legacy key fallback
    if (loaded.length === 0) {
      const legacyRaw = localStorage.getItem('uiv_vaults_v2');
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw);
        if (Array.isArray(legacy)) {
          const migrated = legacy.map(migrateVault).filter(Boolean) as Vault[];
          if (migrated.length > 0) {
            loaded = migrated;
          }
        }
      }
    }
  } catch (err) {
    console.error('Error loading vaults:', err);
  }

  if (loaded.length === 0) {
    loaded = DEFAULT_VAULTS.map((v) => ({ ...v }));
  }

  const { canonicalVaults } = deduplicateVaults(loaded);
  try {
    localStorage.setItem(STORAGE_KEYS.VAULTS, JSON.stringify(canonicalVaults));
  } catch {}
  return canonicalVaults;
}

export function saveVaults(vaults: Vault[]): void {
  const { canonicalVaults } = deduplicateVaults(vaults);
  try {
    localStorage.setItem(STORAGE_KEYS.VAULTS, JSON.stringify(canonicalVaults));
  } catch (err) {
    console.error('Error saving vaults:', err);
  }
  scheduleDatabaseSave({ vaults: canonicalVaults });
}

export function loadActiveVaultId(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEYS.ACTIVE_VAULT);
  } catch {
    return null;
  }
}

export function saveActiveVaultId(vaultId: string | null): void {
  try {
    if (vaultId) {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_VAULT, vaultId);
    } else {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_VAULT);
    }
  } catch {}
  scheduleDatabaseSave({ activeVaultId: vaultId });
}

// ---------------------------------------------------------------------------
// PIN lock (browser-local, SHA-256 + random salt via Web Crypto)
// ---------------------------------------------------------------------------

export function isVaultLocked(vault: Vault): boolean {
  return Boolean(vault.pin);
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function setVaultPin(
  vault: Vault,
  pin: string,
  hint?: string
): Promise<Vault> {
  if (!pin.trim()) throw new Error('PIN cannot be empty.');
  const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const hashed = await hashPin(pin.trim(), salt);
  return { ...vault, pin: hashed, pinSalt: salt, pinHint: hint?.trim() || null };
}

export async function verifyVaultPin(vault: Vault, pin: string): Promise<boolean> {
  if (!vault.pin || !vault.pinSalt) return true;
  const hashed = await hashPin(pin.trim(), vault.pinSalt);
  return hashed === vault.pin;
}

export function clearVaultPin(vault: Vault): Vault {
  return { ...vault, pin: null, pinSalt: null, pinHint: null };
}

export function isVaultUnlocked(
  vault: Vault,
  unlockMap?: Record<string, boolean>
): boolean {
  if (!isVaultLocked(vault)) return true;
  if (unlockMap && unlockMap[vault.id]) return true;
  try {
    return sessionStorage.getItem(`vf_unlock_${vault.id}`) === vault.pin;
  } catch {
    return false;
  }
}

/** Which vault root (if any) contains a given absolute folder path. */
export function vaultRootForFolder(vault: Vault, folder: string): string | null {
  for (const root of vault.folderPaths) {
    const norm = root.replace(/\/+$/, '');
    if (folder === norm || folder.startsWith(`${norm}/`)) return root;
  }
  return null;
}

export interface FolderTreeNode {
  name: string;
  path: string; // e.g. "Photography/Urban"
  children: FolderTreeNode[];
  imageCount: number;
}

/**
 * Builds a hierarchical folder tree from a flat list of subfolder paths and images
 */
export function buildFolderTree(
  subfolders: string[],
  images: ImageItem[],
  vaultId?: string | null
): FolderTreeNode[] {
  const rootMap = new Map<string, FolderTreeNode>();

  // Filter images relevant to vault if specified
  const relevantImages = vaultId
    ? images.filter((img) => img.vaultId === vaultId || !img.vaultId)
    : images;

  // Collect all unique folder paths (excluding canonical 'Root')
  const allPathsSet = new Set<string>();
  subfolders.forEach((p) => {
    if (p && p.trim().toLowerCase() !== 'root') {
      const parts = p.split('/').filter(Boolean);
      let cumulative = '';
      parts.forEach((part) => {
        cumulative = cumulative ? `${cumulative}/${part}` : part;
        if (cumulative.toLowerCase() !== 'root') {
          allPathsSet.add(cumulative);
        }
      });
    }
  });

  relevantImages.forEach((img) => {
    if (img.folder && img.folder.trim().toLowerCase() !== 'root') {
      const parts = img.folder.split('/').filter(Boolean);
      let cumulative = '';
      parts.forEach((part) => {
        cumulative = cumulative ? `${cumulative}/${part}` : part;
        if (cumulative.toLowerCase() !== 'root') {
          allPathsSet.add(cumulative);
        }
      });
    }
  });

  // Calculate image counts for each exact folder
  const exactCounts = new Map<string, number>();
  relevantImages.forEach((img) => {
    const f = img.folder || 'Root';
    exactCounts.set(f, (exactCounts.get(f) || 0) + 1);
  });

  // Helper to ensure node exists in tree
  function getOrCreateNode(path: string): FolderTreeNode {
    const parts = path.split('/').filter(Boolean);
    const topName = parts[0];

    if (!rootMap.has(topName)) {
      rootMap.set(topName, {
        name: topName,
        path: topName,
        children: [],
        imageCount: 0,
      });
    }

    let current = rootMap.get(topName)!;
    let currPath = topName;

    for (let i = 1; i < parts.length; i++) {
      currPath = `${currPath}/${parts[i]}`;
      let child = current.children.find((c) => c.name === parts[i]);
      if (!child) {
        child = {
          name: parts[i],
          path: currPath,
          children: [],
          imageCount: 0,
        };
        current.children.push(child);
      }
      current = child;
    }

    return current;
  }

  // Populate all nodes
  Array.from(allPathsSet).forEach((p) => getOrCreateNode(p));

  // Compute total counts (including subfolders)
  function computeTotals(node: FolderTreeNode): number {
    const directCount = exactCounts.get(node.path) || 0;
    const childrenTotal = node.children.reduce((acc, c) => acc + computeTotals(c), 0);
    node.imageCount = directCount + childrenTotal;
    return node.imageCount;
  }

  const roots = Array.from(rootMap.values())
    .filter((r) => r.name.toLowerCase() !== 'root' && r.path.toLowerCase() !== 'root')
    .sort((a, b) => a.name.localeCompare(b.name));
  roots.forEach((r) => computeTotals(r));

  return roots;
}

/**
 * Checks if candidateFolder matches targetFolder either directly or recursively
 */
export function isFolderMatching(
  candidateFolder: string,
  targetFolder: string,
  recursive = true
): boolean {
  if (targetFolder === '/' || targetFolder === '' || targetFolder.toLowerCase() === 'root') return true;
  if (candidateFolder === targetFolder) return true;
  if (!recursive) return false;
  return candidateFolder.startsWith(`${targetFolder}/`);
}

export interface VaultScanProgress {
  currentPath: string;
  filesFound: number;
  subfoldersFound: number;
  isScanning: boolean;
}

export interface DiscoveredVaultFile {
  file: File;
  relativePath: string; // e.g. "Characters/Miku/portrait.png"
  subfolder: string; // e.g. "Characters/Miku"
}

/**
 * Recursively scans a FileSystemDirectoryHandle (File System Access API)
 * Traverses every subfolder down to any depth.
 */
export async function scanDirectoryHandleRecursively(
  dirHandle: any,
  parentPath = '',
  onProgress?: (progress: VaultScanProgress) => void
): Promise<{ files: DiscoveredVaultFile[]; subfolders: string[] }> {
  const files: DiscoveredVaultFile[] = [];
  const subfolderSet = new Set<string>();

  async function traverse(currentDir: any, currentRelativePath: string) {
    if (currentRelativePath) {
      subfolderSet.add(currentRelativePath);
    }

    if (onProgress) {
      onProgress({
        currentPath: currentRelativePath || dirHandle.name,
        filesFound: files.length,
        subfoldersFound: subfolderSet.size,
        isScanning: true,
      });
    }

    // @ts-ignore
    for await (const entry of currentDir.values()) {
      if (entry.kind === 'directory') {
        const nextSubPath = currentRelativePath
          ? `${currentRelativePath}/${entry.name}`
          : entry.name;
        subfolderSet.add(nextSubPath);
        await traverse(entry, nextSubPath);
      } else if (entry.kind === 'file') {
        const file = await entry.getFile();
        if (isImageOrMediaFile(file.name)) {
          const filePath = currentRelativePath
            ? `${currentRelativePath}/${file.name}`
            : file.name;
          files.push({
            file,
            relativePath: filePath,
            subfolder: currentRelativePath || 'Root',
          });

          if (onProgress && files.length % 5 === 0) {
            onProgress({
              currentPath: filePath,
              filesFound: files.length,
              subfoldersFound: subfolderSet.size,
              isScanning: true,
            });
          }
        }
      }
    }
  }

  await traverse(dirHandle, '');
  return { files, subfolders: Array.from(subfolderSet).sort() };
}

/**
 * Parses FileList from native webkitdirectory input, preserving recursive subfolders
 */
export function parseRecursiveFileList(
  fileList: FileList,
  rootPrefix = ''
): { files: DiscoveredVaultFile[]; subfolders: string[] } {
  const files: DiscoveredVaultFile[] = [];
  const subfolderSet = new Set<string>();

  for (let i = 0; i < fileList.length; i++) {
    const file = fileList[i];
    if (!isImageOrMediaFile(file.name)) continue;

    // file.webkitRelativePath e.g. "RootFolder/Sub1/Sub2/file.png"
    // @ts-ignore
    const relPath: string = file.webkitRelativePath || file.name;
    const parts = relPath.split('/').filter(Boolean);

    // If webkitRelativePath exists, first part is the chosen folder
    let subfolder = 'Root';
    let cleanRelPath = file.name;

    if (parts.length > 1) {
      // Exclude top-level folder name or keep as subfolder
      const folderParts = parts.slice(1, -1);
      subfolder = folderParts.length > 0 ? folderParts.join('/') : parts[0];
      cleanRelPath = parts.slice(1).join('/') || file.name;
    }

    if (subfolder && subfolder !== 'Root') {
      subfolderSet.add(subfolder);
    }

    files.push({
      file,
      relativePath: cleanRelPath,
      subfolder,
    });
  }

  return {
    files,
    subfolders: Array.from(subfolderSet).sort(),
  };
}

export function isImageOrMediaFile(filename: string): boolean {
  return /\.(jpg|jpeg|png|gif|webp|svg|bmp|avif|ico|tiff|apng|mp4|webm)$/i.test(filename);
}

/**
 * Transforms DiscoveredVaultFiles into ImageItems with multi-hash computation,
 * caching already-scanned files and committing in progressive batches.
 */
export async function convertDiscoveredFilesToItems(
  discovered: DiscoveredVaultFile[],
  vault: Vault,
  existingItems?: ImageItem[],
  onProgress?: (index: number, total: number, fileName?: string, isCached?: boolean) => void,
  checkShouldPauseOrStop?: () => Promise<boolean>,
  onBatchCommit?: (batch: ImageItem[]) => void
): Promise<ImageItem[] & { cachedCount: number; newCount: number }> {
  const existingMap = new Map<string, ImageItem>();
  if (existingItems && existingItems.length > 0) {
    for (const ex of existingItems) {
      if (ex.vaultId === vault.id) {
        if (ex.relativePath) existingMap.set(ex.relativePath, ex);
        if (ex.name) existingMap.set(ex.name, ex);
      }
    }
  }

  let cachedCount = 0;
  let newCount = 0;
  const newItems: ImageItem[] = [];
  const batchAccumulator: ImageItem[] = [];
  const BATCH_SIZE = 25;

  for (let i = 0; i < discovered.length; i++) {
    if (checkShouldPauseOrStop) {
      const ok = await checkShouldPauseOrStop();
      if (!ok) break;
    }
    const item = discovered[i];
    const key = item.relativePath || item.file.name;
    const existing = existingMap.get(key) || (item.file.name ? existingMap.get(item.file.name) : undefined);

    if (existing && existing.size === item.file.size && existing.hash) {
      const reusedItem: ImageItem = {
        ...existing,
        folder: item.subfolder,
        relativePath: item.relativePath,
        vaultId: vault.id,
        vaultRootPath: vault.folderPaths[0],
      };
      newItems.push(reusedItem);
      batchAccumulator.push(reusedItem);
      cachedCount++;

      if (onProgress && (i % 10 === 0 || i === discovered.length - 1)) {
        onProgress(i + 1, discovered.length, item.file.name, true);
      }
    } else {
      const url = URL.createObjectURL(item.file);
      const ext = (item.file.name.split('.').pop() || 'jpg').toLowerCase() as ImageFormat;
      const isAnim = ext === 'gif' || ext === 'apng' || ext === 'mp4' || ext === 'webm';

      // Get dimensions
      const dimensions = await new Promise<{ w: number; h: number }>((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.width || 1920, h: img.height || 1080 });
        img.onerror = () => resolve({ w: 1920, h: 1080 });
        img.src = url;
      });

      // Compute multi-hash (dHash, pHash, aHash, exactHash)
      const hashes = await computeMultiHash(url, item.file.size);

      const safeKey = (item.relativePath || item.file.name || `${i}`).toLowerCase().replace(/[^a-z0-9_-]/g, '_');
      const freshItem: ImageItem = {
        id: `vault-${vault.id}-${safeKey}`,
        name: item.file.name,
        src: url,
        thumbnailSrc: url,
        size: item.file.size,
        width: dimensions.w,
        height: dimensions.h,
        format: ext,
        folder: item.subfolder,
        relativePath: item.relativePath,
        vaultId: vault.id,
        vaultRootPath: vault.folderPaths[0],
        dateAdded: Date.now() - i * 1000,
        category: isAnim ? 'Animations' : 'Photos',
        tags: [
          { name: ext, category: 'meta' },
          ...(item.subfolder && item.subfolder !== 'Root'
            ? [{ name: item.subfolder.toLowerCase().replace(/[^a-z0-9]/g, '_'), category: 'general' }]
            : []),
        ],
        rating: 0,
        isFavorite: false,
        isAnimated: isAnim,
        animationType: isAnim ? (ext as any) : undefined,
        hash: hashes.dHash,
        pHash: hashes.pHash,
        aHash: hashes.aHash,
        exactHash: hashes.exactHash,
      };

      newItems.push(freshItem);
      batchAccumulator.push(freshItem);
      newCount++;

      if (onProgress) {
        onProgress(i + 1, discovered.length, item.file.name, false);
      }
    }

    if (onBatchCommit && (batchAccumulator.length >= BATCH_SIZE || i === discovered.length - 1)) {
      onBatchCommit([...batchAccumulator]);
      batchAccumulator.length = 0;
    }
  }

  const result = newItems as ImageItem[] & { cachedCount: number; newCount: number };
  result.cachedCount = cachedCount;
  result.newCount = newCount;
  return result;
}

export interface ServerScannedFile {
  name: string;
  fullPath: string;
  relativePath: string;
  subfolder: string;
  size: number;
  mtime: number;
  format: string;
}

/**
 * Calls backend /api/scan to recursively discover all media under vault folderPaths.
 * Returns null if backend is unreachable or not in node/electron server mode.
 */
export async function scanVaultViaBackend(
  vault: Vault,
  onProgress?: (progress: VaultScanProgress) => void
): Promise<{ files: ServerScannedFile[]; subfolders: string[] } | null> {
  try {
    const res = await fetch('/api/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paths: vault.folderPaths }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data.status === 'ok' && Array.isArray(data.files)) {
      if (onProgress) {
        onProgress({
          currentPath: vault.name,
          filesFound: data.files.length,
          subfoldersFound: data.subfolders.length,
          isScanning: false,
        });
      }
      return {
        files: data.files,
        subfolders: data.subfolders || [],
      };
    }
  } catch {
    /* backend /api/scan not available */
  }
  return null;
}

/**
 * Converts files discovered via /api/scan into rich ImageItem objects with multi-hash computation,
 * caching already-scanned files and committing in progressive batches.
 */
export async function convertServerFilesToItems(
  discovered: ServerScannedFile[],
  vault: Vault,
  existingItems?: ImageItem[],
  onProgress?: (index: number, total: number, fileName?: string, isCached?: boolean) => void,
  checkShouldPauseOrStop?: () => Promise<boolean>,
  onBatchCommit?: (batch: ImageItem[]) => void
): Promise<ImageItem[] & { cachedCount: number; newCount: number }> {
  const existingMap = new Map<string, ImageItem>();
  if (existingItems && existingItems.length > 0) {
    for (const ex of existingItems) {
      if (ex.vaultId === vault.id) {
        if (ex.relativePath) existingMap.set(ex.relativePath, ex);
        if (ex.name) existingMap.set(ex.name, ex);
      }
    }
  }

  let cachedCount = 0;
  let newCount = 0;
  const newItems: ImageItem[] = [];
  const batchAccumulator: ImageItem[] = [];
  // Dynamically scale batch size to prevent React re-render thrashing on massive libraries
  const BATCH_SIZE = discovered.length > 5000 ? 500 : (discovered.length > 500 ? 100 : 25);
  let lastCommitTime = Date.now();

  for (let i = 0; i < discovered.length; i++) {
    if (checkShouldPauseOrStop) {
      const ok = await checkShouldPauseOrStop();
      if (!ok) break;
    }
    const item = discovered[i];
    const key = item.relativePath || item.name;
    const existing = existingMap.get(key) || (item.name ? existingMap.get(item.name) : undefined);

    // If an existing item has the same size and already computed hash, reuse it!
    if (existing && existing.size === item.size && existing.hash) {
      const thumbUrl = existing.thumbnailSrc && existing.thumbnailSrc.startsWith('/api/thumbnail?path=')
        ? existing.thumbnailSrc
        : `/api/thumbnail?path=${encodeURIComponent(item.fullPath)}`;
      const reusedItem: ImageItem = {
        ...existing,
        thumbnailSrc: thumbUrl,
        folder: item.subfolder,
        relativePath: item.relativePath,
        vaultId: vault.id,
        vaultRootPath: vault.folderPaths[0],
      };
      newItems.push(reusedItem);
      batchAccumulator.push(reusedItem);
      cachedCount++;

      if (onProgress && (i % 25 === 0 || i === discovered.length - 1)) {
        onProgress(i + 1, discovered.length, item.name, true);
      }
    } else {
      const mediaUrl = `/api/media?path=${encodeURIComponent(item.fullPath)}`;
      const thumbUrl = `/api/thumbnail?path=${encodeURIComponent(item.fullPath)}`;
      const ext = (item.format || 'jpg').toLowerCase() as ImageFormat;
      const isAnim = ext === 'gif' || ext === 'apng' || ext === 'mp4' || ext === 'webm';

      // Compute perceptual hashes if library is small; for bulk libraries (>300 files), use fast metadata hashing to prevent main-thread OOM
      let hashes = { dHash: '', pHash: '', aHash: '', exactHash: '' };
      if (discovered.length <= 300) {
        try {
          hashes = await computeMultiHash(mediaUrl, item.size);
        } catch {
          /* hash generation fallback */
        }
      }

      if (!hashes.exactHash) {
        // High-speed non-blocking FNV-1a hash based on path, size, and modified time
        const seedStr = `${item.fullPath}:${item.size}:${item.mtime || 0}`;
        let h1 = 0x811c9dc5;
        let h2 = 0x811c9dc5;
        for (let si = 0; si < seedStr.length; si++) {
          const c = seedStr.charCodeAt(si);
          h1 = Math.imul(h1 ^ c, 0x01000193);
          h2 = Math.imul(h2 ^ (c + si), 0x01000193);
        }
        hashes.exactHash = (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
        hashes.dHash = hashes.exactHash;
        hashes.pHash = hashes.exactHash;
      }

      const safeKey = (item.relativePath || item.name || `${i}`).toLowerCase().replace(/[^a-z0-9_-]/g, '_');
      const freshItem: ImageItem = {
        id: `vault-${vault.id}-${safeKey}`,
        name: item.name,
        src: mediaUrl,
        thumbnailSrc: thumbUrl,
        size: item.size,
        width: 1920,
        height: 1080,
        format: ext,
        folder: item.subfolder,
        relativePath: item.relativePath,
        vaultId: vault.id,
        vaultRootPath: vault.folderPaths[0],
        dateAdded: item.mtime || Date.now() - i * 1000,
        category: isAnim ? 'Animations' : 'Photos',
        tags: [
          { name: ext, category: 'meta' },
          ...(item.subfolder && item.subfolder !== 'Root'
            ? [{ name: item.subfolder.toLowerCase().replace(/[^a-z0-9]/g, '_'), category: 'general' }]
            : []),
        ],
        rating: 0,
        isFavorite: false,
        isAnimated: isAnim,
        animationType: isAnim ? (ext as any) : undefined,
        hash: hashes.dHash,
        pHash: hashes.pHash,
        aHash: hashes.aHash,
        exactHash: hashes.exactHash,
      };

      newItems.push(freshItem);
      batchAccumulator.push(freshItem);
      newCount++;

      if (onProgress && (i % 25 === 0 || i === discovered.length - 1)) {
        onProgress(i + 1, discovered.length, item.name, false);
      }
    }

    // Incremental batch commit: periodically flush newly processed items so progress is saved
    const isLastItem = i === discovered.length - 1;
    const isBatchFull = batchAccumulator.length >= BATCH_SIZE;
    const isTimeThresholdMet = Date.now() - lastCommitTime >= 1000;

    if ((isBatchFull && isTimeThresholdMet) || isLastItem) {
      lastCommitTime = Date.now();
      const batchSnapshot = [...batchAccumulator];
      if (onBatchCommit && batchSnapshot.length > 0) {
        onBatchCommit(batchSnapshot);
      }
      // Fire-and-forget background thumbnail pre-warming
      if (batchSnapshot.length > 0) {
        const filesToWarm = batchSnapshot.map((img) => ({
          fullPath: img.vaultRootPath && img.relativePath
            ? `${img.vaultRootPath}/${img.relativePath}`
            : decodeURIComponent((img.src || '').replace('/api/media?path=', '')),
          size: img.size,
        })).filter((f) => Boolean(f.fullPath));
        if (filesToWarm.length > 0) {
          fetch('/api/thumbnails/prewarm', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ files: filesToWarm }),
          }).catch(() => {});
        }
      }
      batchAccumulator.length = 0;
    }
  }

  const result = newItems as ImageItem[] & { cachedCount: number; newCount: number };
  result.cachedCount = cachedCount;
  result.newCount = newCount;
  return result;
}
