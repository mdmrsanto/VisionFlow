import { CustomTagCategory, ImageItem, ViewerSettings } from '../types';
import { scheduleDatabaseSave, normalizeImageEndpoints } from './dbSync';
import { memoryManager } from './memoryManager';

const STORAGE_KEYS = {
  SETTINGS: 'uiv_settings_v2',
  IMAGES: 'uiv_images_v2',
  CUSTOM_TAG_CATEGORIES: 'uiv_custom_tag_cats_v1',
  CUSTOM_CATEGORIES: 'uiv_custom_cats_v1',
  CUSTOM_FOLDERS: 'uiv_custom_folders_v1',
  RECENT_TAGS: 'uiv_recent_tags_v1',
};

export const DEFAULT_CUSTOM_TAG_CATEGORIES: CustomTagCategory[] = [
  { id: 'general', name: 'General', color: '#38bdf8', bgColor: 'rgba(56, 189, 248, 0.12)', borderColor: '#0284c7' },
  { id: 'artist', name: 'Artist', color: '#f43f5e', bgColor: 'rgba(244, 63, 94, 0.12)', borderColor: '#e11d48' },
  { id: 'copyright', name: 'Series / Copyright', color: '#c084fc', bgColor: 'rgba(192, 132, 252, 0.12)', borderColor: '#9333ea' },
  { id: 'character', name: 'Character', color: '#4ade80', bgColor: 'rgba(74, 222, 128, 0.12)', borderColor: '#16a34a' },
  { id: 'meta', name: 'Meta', color: '#fbbf24', bgColor: 'rgba(251, 191, 36, 0.12)', borderColor: '#d97706' },
];

export const DEFAULT_CATEGORIES: string[] = [
  'All',
  'Favorites'
];

export const DEFAULT_SETTINGS: ViewerSettings = {
  mouseWheelAction: 'zoom',
  doubleClickAction: 'toggleZoom',
  middleClickAction: 'resetZoom',
  zoomStep: 0.25,
  maxPreloadImages: 3,
  maxMemoryCacheMb: 250,
  fitMode: 'contain',
  viewerNavZoneWidthPercent: 20,
  viewerHeaderPinned: false,
  viewerBackgroundOpacity: 95,
  webtoonMaxWidth: 'medium',
  theme: 'dark',
  uiDensity: 'comfortable',
  thumbnailSize: 'md',
  galleryLayout: 'grid',
  galleryMode: 'infinite',
  itemsPerPage: 50,
  sortField: 'dateAdded',
  sortOrder: 'desc',
  folderViewMode: 'tree',
  filmstripPosition: 'bottom',
  filmstripVisible: true,
  filmstripSize: 72,
  navbarButtons: {
    showVaults: true,
    showOpenFolder: true,
    showAddImages: true,
    showGalleryDl: true,
    showDuplicates: true,
    showSort: true,
    showLayoutPicker: true,
  },
  viewerButtons: {
    showZoom: true,
    showFitMode: true,
    showPinHeader: true,
    showSlideshow: true,
    showFavorite: true,
    showTags: true,
    showTransform: true,
    showDownload: true,
    showFilmstrip: true,
    showInfo: true,
    showAnimToggle: true,
    showFullscreen: true,
  },
  viewerContextMenu: {
    showFitModes: true,
    showNavigation: true,
    showTransformations: true,
    showClipboard: true,
    showDetails: true,
    showQuickConfig: true,
  },
  autoHideControlsDelay: 3,
  showExifInViewer: false,
  showAnimControls: false,
  smoothTransitions: true,
  loopNavigation: true,
  priorityLocalFirst: true,
  confirmBeforeDelete: true,
  autoplayAnimations: true,
  loopAnimations: true,
  animateThumbnails: 'always',
  recordSearchHistory: true,
  customTagCategories: DEFAULT_CUSTOM_TAG_CATEGORIES,
  customCategories: DEFAULT_CATEGORIES,
  keybindings: {
    next: 'ArrowRight',
    prev: 'ArrowLeft',
    zoomIn: '=',
    zoomOut: '-',
    zoomReset: '0',
    zoomOriginal: '1',
    fullscreen: 'f',
    rotateCW: 'r',
    rotateCCW: 'l',
    flipH: 'h',
    flipV: 'v',
    toggleInfo: 'i',
    toggleFavorite: 's',
    openTags: 't',
    delete: 'Delete',
    close: 'Escape',
    toggleSelect: 'b'
  }
};

export function loadSettings(): ViewerSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch (err) {
    console.error('Error loading settings:', err);
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: ViewerSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  } catch (err) {
    console.error('Error saving settings:', err);
  }
  scheduleDatabaseSave({ settings });
}

export function deduplicateImages(images: ImageItem[]): ImageItem[] {
  const seen = new Set<string>();
  const deduped: ImageItem[] = [];

  for (const img of images) {
    if (!img) continue;
    // Primary key: vaultId + relativePath if available, else src or id
    const key = img.vaultId && img.relativePath
      ? `vault:${img.vaultId}:${img.relativePath.toLowerCase()}`
      : img.src
      ? `src:${img.src}`
      : img.id;

    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(img);
    }
  }

  return deduped;
}

export function loadImages(): ImageItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.IMAGES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : [];
    return normalizeImageEndpoints(deduplicateImages(list));
  } catch (err) {
    console.error('Error loading images:', err);
    return [];
  }
}

export function saveImages(images: ImageItem[]): void {
  try {
    const deduped = deduplicateImages(images);
    // localStorage has a strict 5MB limit in Chromium. Storing >2,500 items triggers QuotaExceededError and freezes main thread.
    // For large libraries, database.json via /api/db is the authoritative persistent storage.
    if (deduped.length <= 2500) {
      localStorage.setItem(STORAGE_KEYS.IMAGES, JSON.stringify(deduped));
    } else {
      localStorage.removeItem(STORAGE_KEYS.IMAGES);
    }
  } catch (err) {
    console.warn('Skipped localStorage image cache (persisting safely via server database.json):', err);
  }
  scheduleDatabaseSave({ images });
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

/**
 * Preloader utility to optimize memory:
 * Only holds active Image elements in memory up to maxPreload ahead and behind,
 * while strictly respecting the user's maxMemoryCacheMb RAM budget (100MB - 500MB).
 */
class ImagePreloader {
  private cache = new Map<string, { img: HTMLImageElement; bytes: number }>();
  private maxCache = 6;
  private maxBudgetMb = 250;

  setMaxCache(max: number, budgetMb = 250) {
    this.maxCache = Math.max(2, max * 2);
    this.maxBudgetMb = Math.max(100, Math.min(500, budgetMb));
  }

  preload(urls: string[]) {
    // Keep cache pruned to maxCache and RAM budget
    while (this.cache.size > this.maxCache || !memoryManager.isWithinBudget(0, this.maxBudgetMb)) {
      const firstKey = this.cache.keys().next().value;
      if (!firstKey) break;
      const entry = this.cache.get(firstKey);
      if (entry) {
        entry.img.src = '';
        memoryManager.unregister(firstKey);
      }
      this.cache.delete(firstKey);
    }

    urls.forEach((url) => {
      if (!url || this.cache.has(url)) return;
      // Estimate ~8MB per full-resolution texture
      const estimatedBytes = 1920 * 1080 * 4;
      if (!memoryManager.isWithinBudget(estimatedBytes, this.maxBudgetMb)) {
        // Evict oldest from preloader cache to make room
        const firstKey = this.cache.keys().next().value;
        if (firstKey) {
          const entry = this.cache.get(firstKey);
          if (entry) {
            entry.img.src = '';
            memoryManager.unregister(firstKey);
          }
          this.cache.delete(firstKey);
        }
      }

      const img = new Image();
      img.src = url;
      memoryManager.register(url, estimatedBytes);
      this.cache.set(url, { img, bytes: estimatedBytes });
    });
  }

  clear() {
    this.cache.forEach((entry, url) => {
      entry.img.src = '';
      memoryManager.unregister(url);
    });
    this.cache.clear();
  }
}

export const preloader = new ImagePreloader();
