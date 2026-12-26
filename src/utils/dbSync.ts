import { ImageItem, Vault, ViewerSettings, CustomTagCategory } from '../types';
import { deduplicateImages } from './storage';
import { deduplicateVaults } from './vault';

export interface SharedDatabase {
  version: number;
  updatedAt: number;
  vaults: Vault[];
  activeVaultId: string | null;
  images: ImageItem[];
  settings?: ViewerSettings;
  customTagCategories?: CustomTagCategory[];
  customCategories?: string[];
  customFolders?: string[];
  recentTags?: string[];
}

let lastSyncedTimestamp = 0;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let pendingUpdates: Partial<SharedDatabase> = {};
let isSyncing = false;

/**
 * Normalizes image thumbnail URLs to leverage the fast streaming thumbnail endpoint
 */
export function normalizeImageEndpoints(images: ImageItem[]): ImageItem[] {
  return images.map((img) => {
    // If the image is a server file and thumbnailSrc is missing or points to full media, upgrade to /api/thumbnail
    if (
      img.src &&
      img.src.startsWith('/api/media?path=') &&
      (!img.thumbnailSrc || img.thumbnailSrc.startsWith('/api/media?path='))
    ) {
      return {
        ...img,
        thumbnailSrc: img.src.replace('/api/media?path=', '/api/thumbnail?path='),
      };
    }
    return img;
  });
}

/**
 * Fetches the shared database from the local VisionFlow backend (/api/db)
 */
export async function fetchSharedDatabase(): Promise<SharedDatabase | null> {
  try {
    const res = await fetch('/api/db', {
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (!res.ok) return null;
    const body = await res.json();
    if (body.status === 'ok' && body.data) {
      const rawVaults = Array.isArray(body.data.vaults) ? body.data.vaults : [];
      let rawImages = Array.isArray(body.data.images) ? body.data.images : [];

      const { canonicalVaults, idMapping } = deduplicateVaults(rawVaults, rawImages);
      body.data.vaults = canonicalVaults;

      if (body.data.activeVaultId && idMapping[body.data.activeVaultId]) {
        body.data.activeVaultId = idMapping[body.data.activeVaultId];
      }

      if (rawImages.length > 0) {
        if (Object.keys(idMapping).length > 0) {
          rawImages = rawImages.map((img: ImageItem) => {
            if (img.vaultId && idMapping[img.vaultId]) {
              return { ...img, vaultId: idMapping[img.vaultId] };
            }
            return img;
          });
        }
        body.data.images = normalizeImageEndpoints(deduplicateImages(rawImages));
      }
      lastSyncedTimestamp = body.data.updatedAt || Date.now();
      return body.data;
    }
    return null;
  } catch (err) {
    // Backend API not reachable (pure static or server down)
    return null;
  }
}

/**
 * Pushes updates to the shared database file on disk (/api/db)
 */
export async function saveSharedDatabase(updates: Partial<SharedDatabase>): Promise<boolean> {
  try {
    let cleanedVaults = updates.vaults;
    let cleanedImages = updates.images;
    let activeVaultId = updates.activeVaultId;

    if (cleanedVaults && Array.isArray(cleanedVaults)) {
      const { canonicalVaults, idMapping } = deduplicateVaults(cleanedVaults, cleanedImages || []);
      cleanedVaults = canonicalVaults;
      if (activeVaultId && idMapping[activeVaultId]) {
        activeVaultId = idMapping[activeVaultId];
      }
      if (cleanedImages && Object.keys(idMapping).length > 0) {
        cleanedImages = cleanedImages.map((img) => {
          if (img.vaultId && idMapping[img.vaultId]) {
            return { ...img, vaultId: idMapping[img.vaultId] };
          }
          return img;
        });
      }
    }

    if (cleanedImages) {
      cleanedImages = deduplicateImages(cleanedImages);
    }

    const payload = {
      ...updates,
      ...(cleanedVaults ? { vaults: cleanedVaults } : {}),
      ...(cleanedImages ? { images: cleanedImages } : {}),
      ...(activeVaultId !== undefined ? { activeVaultId } : {}),
      updatedAt: Date.now(),
    };
    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return false;
    const body = await res.json();
    if (body.status === 'ok') {
      lastSyncedTimestamp = body.updatedAt || Date.now();
      return true;
    }
    return false;
  } catch (err) {
    console.warn('[VisionFlow DB] Failed to save shared database:', err);
    return false;
  }
}

/**
 * Schedules a debounced database save (flushes to /api/db within 400ms)
 */
export function scheduleDatabaseSave(updates: Partial<SharedDatabase>, delayMs = 400): void {
  pendingUpdates = {
    ...pendingUpdates,
    ...updates,
  };

  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }

  debounceTimer = setTimeout(async () => {
    if (isSyncing) {
      // Re-schedule if a request is currently inflight
      scheduleDatabaseSave({}, 200);
      return;
    }
    const toFlush = { ...pendingUpdates };
    pendingUpdates = {};
    isSyncing = true;
    try {
      await saveSharedDatabase(toFlush);
    } finally {
      isSyncing = false;
    }
  }, delayMs);
}

export interface SyncHandlers {
  onDataLoaded: (data: SharedDatabase) => void;
  getCurrentState: () => {
    vaults: Vault[];
    images: ImageItem[];
    settings?: ViewerSettings;
    activeVaultId?: string | null;
    customTagCategories?: CustomTagCategory[];
    customCategories?: string[];
  };
}

/**
 * Initializes shared database synchronization.
 * If backend has existing database, hydrates application state.
 * If backend database is empty but client has local data, automatically seeds the backend database.
 * Listens to window focus to automatically reflect external changes across browser and desktop app.
 */
export async function initDatabaseSync(handlers: SyncHandlers): Promise<void> {
  const serverDb = await fetchSharedDatabase();

  if (serverDb) {
    // Server database exists! Hydrate the client application
    handlers.onDataLoaded(serverDb);
  } else {
    // Server database is empty or new. Auto-migrate local storage data to shared server database
    const local = handlers.getCurrentState();
    if (
      (local.images && local.images.length > 0) ||
      (local.vaults && local.vaults.length > 0)
    ) {
      const initialDb: SharedDatabase = {
        version: 1,
        updatedAt: Date.now(),
        vaults: local.vaults,
        activeVaultId: local.activeVaultId || null,
        images: normalizeImageEndpoints(local.images),
        settings: local.settings,
        customTagCategories: local.customTagCategories,
        customCategories: local.customCategories,
      };
      await saveSharedDatabase(initialDb);
    }
  }

  // Cross-environment auto-synchronization:
  // When window regains focus, check if the shared database on disk was updated by the other app
  let lastFocusCheckTime = 0;
  const handleFocus = async () => {
    // Throttle focus syncs to at most once every 5 seconds to prevent freezing the UI on window open/minimize
    const now = Date.now();
    if (now - lastFocusCheckTime < 5000) return;
    lastFocusCheckTime = now;

    const latest = await fetchSharedDatabase();
    if (latest && latest.updatedAt > lastSyncedTimestamp) {
      handlers.onDataLoaded(latest);
    }
  };

  window.addEventListener('focus', handleFocus);
}
