import { ViewerResumeSession } from '../types';

/**
 * Vault-Specific Query History & Bookmarks Manager
 *
 * Stores search query history, bookmarked/pinned queries, and viewer resume sessions isolated per vault.
 */

const HISTORY_PREFIX = 'visionflow_search_hist_';
const BOOKMARK_PREFIX = 'visionflow_search_bkmk_';
const RESUME_PREFIX = 'visionflow_viewer_resume_';

function getHistoryKey(vaultId?: string | null): string {
  return `${HISTORY_PREFIX}${vaultId || 'default'}`;
}

function getBookmarkKey(vaultId?: string | null): string {
  return `${BOOKMARK_PREFIX}${vaultId || 'default'}`;
}

function getResumeKey(vaultId?: string | null): string {
  return `${RESUME_PREFIX}${vaultId || 'default'}`;
}

export function getVaultSearchHistory(vaultId?: string | null): string[] {
  try {
    const raw = localStorage.getItem(getHistoryKey(vaultId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.error('Failed to read vault search history:', e);
    return [];
  }
}

export function addVaultSearchHistory(
  vaultId: string | null | undefined,
  query: string,
  maxItems = 25
): string[] {
  const clean = query.trim();
  if (!clean) return getVaultSearchHistory(vaultId);

  try {
    const current = getVaultSearchHistory(vaultId);
    // Remove if already exists so it pops to top
    const filtered = current.filter(q => q.toLowerCase() !== clean.toLowerCase());
    const updated = [clean, ...filtered].slice(0, maxItems);
    localStorage.setItem(getHistoryKey(vaultId), JSON.stringify(updated));
    return updated;
  } catch (e) {
    console.error('Failed to save vault search history:', e);
    return [];
  }
}

export function removeVaultSearchHistory(
  vaultId: string | null | undefined,
  query: string
): string[] {
  try {
    const current = getVaultSearchHistory(vaultId);
    const updated = current.filter(q => q.toLowerCase() !== query.trim().toLowerCase());
    localStorage.setItem(getHistoryKey(vaultId), JSON.stringify(updated));
    return updated;
  } catch (e) {
    console.error('Failed to remove item from vault search history:', e);
    return [];
  }
}

export function clearVaultSearchHistory(vaultId?: string | null): void {
  try {
    localStorage.removeItem(getHistoryKey(vaultId));
  } catch (e) {
    console.error('Failed to clear vault search history:', e);
  }
}

export function getVaultQueryBookmarks(vaultId?: string | null): string[] {
  try {
    const raw = localStorage.getItem(getBookmarkKey(vaultId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.error('Failed to read vault search bookmarks:', e);
    return [];
  }
}

export function toggleVaultQueryBookmark(
  vaultId: string | null | undefined,
  query: string
): { isBookmarked: boolean; bookmarks: string[] } {
  const clean = query.trim();
  if (!clean) return { isBookmarked: false, bookmarks: getVaultQueryBookmarks(vaultId) };

  try {
    const current = getVaultQueryBookmarks(vaultId);
    const exists = current.some(q => q.toLowerCase() === clean.toLowerCase());
    let updated: string[];
    let isBookmarked: boolean;

    if (exists) {
      updated = current.filter(q => q.toLowerCase() !== clean.toLowerCase());
      isBookmarked = false;
    } else {
      updated = [clean, ...current];
      isBookmarked = true;
    }

    localStorage.setItem(getBookmarkKey(vaultId), JSON.stringify(updated));
    return { isBookmarked, bookmarks: updated };
  } catch (e) {
    console.error('Failed to toggle vault bookmark:', e);
    return { isBookmarked: false, bookmarks: [] };
  }
}

export function removeVaultQueryBookmark(
  vaultId: string | null | undefined,
  query: string
): string[] {
  try {
    const current = getVaultQueryBookmarks(vaultId);
    const updated = current.filter(q => q.toLowerCase() !== query.trim().toLowerCase());
    localStorage.setItem(getBookmarkKey(vaultId), JSON.stringify(updated));
    return updated;
  } catch (e) {
    console.error('Failed to remove vault bookmark:', e);
    return [];
  }
}

export function clearAllSearchHistory(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith(HISTORY_PREFIX) || key.startsWith(BOOKMARK_PREFIX))) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(k => localStorage.removeItem(k));
  } catch (e) {
    console.error('Failed to clear all search history:', e);
  }
}

/**
 * Vault-Specific Image Viewer Resume Session
 */

export function getVaultViewerResumeSession(vaultId?: string | null): ViewerResumeSession | null {
  try {
    const raw = localStorage.getItem(getResumeKey(vaultId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.imageId === 'string') {
      return parsed as ViewerResumeSession;
    }
    return null;
  } catch (e) {
    console.error('Failed to read vault viewer resume session:', e);
    return null;
  }
}

export function saveVaultViewerResumeSession(
  vaultId: string | null | undefined,
  session: ViewerResumeSession
): void {
  try {
    if (!session || !session.imageId) return;
    localStorage.setItem(getResumeKey(vaultId), JSON.stringify(session));
  } catch (e) {
    console.error('Failed to save vault viewer resume session:', e);
  }
}

export function saveVaultSearchStack(
  vaultId: string | null | undefined,
  name: string,
  stack: string[]
): void {
  try {
    const key = `visionflow_saved_search_${vaultId || 'default'}`;
    const raw = localStorage.getItem(key);
    const existing = raw ? JSON.parse(raw) : [];
    const updated = [...existing, { id: Date.now().toString(), name, stack }];
    localStorage.setItem(key, JSON.stringify(updated));
  } catch (e) {
    console.error('Failed to save search stack:', e);
  }
}

export function getVaultSavedSearches(vaultId?: string | null): { id: string, name: string, stack: string[] }[] {
  try {
    const key = `visionflow_saved_search_${vaultId || 'default'}`;
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error('Failed to read saved searches:', e);
    return [];
  }
}
