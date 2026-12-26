import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { 
  ImageItem, 
  ImageTag, 
  SortField, 
  SortOrder, 
  ViewerSettings, 
  ContextMenuState,
  Vault,
  CustomTagCategory,
  ViewerResumeSession
} from './types';
import { 
  DEFAULT_CATEGORIES, 
  DEFAULT_SETTINGS, 
  loadImages, 
  loadSettings, 
  saveImages, 
  saveSettings,
  deduplicateImages
} from './utils/storage';
import { computeImageDHash, computeMultiHash } from './utils/hash';
import { 
  loadVaults, 
  saveVaults, 
  loadActiveVaultId, 
  saveActiveVaultId, 
  isFolderMatching,
  isVaultLocked,
  isVaultUnlocked,
  parseRecursiveFileList,
  verifyVaultPin,
  scanVaultViaBackend,
  convertServerFilesToItems,
  DEFAULT_VAULTS,
  deduplicateVaults
} from './utils/vault';
import { initDatabaseSync, normalizeImageEndpoints } from './utils/dbSync';
import { taskManager } from './utils/taskManager';

import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { GalleryGrid } from './components/GalleryGrid';
import { ImageViewer } from './components/ImageViewer';
import { ContextMenu } from './components/ContextMenu';
import { TagModal } from './components/TagModal';
import { BulkTagModal } from './components/BulkTagModal';
import { DuplicateDetectorModal } from './components/DuplicateDetectorModal';
import { GalleryDlModal } from './components/GalleryDlModal';
import { SettingsModal } from './components/SettingsModal';
import { VaultManagerModal } from './components/VaultManagerModal';
import { SearchHistoryDropdown } from './components/SearchHistoryDropdown';
import { SearchAutocompleteDropdown } from './components/SearchAutocompleteDropdown';
import { SearchHelpModal } from './components/SearchHelpModal';
import { ActiveFilterChipsBar } from './components/ActiveFilterChipsBar';
import { TagCategoryManagerModal } from './components/TagCategoryManagerModal';
import { PaginationBar } from './components/PaginationBar';
import {
  filterImagesByQuery,
  getSearchSuggestions,
  removeTokenFromQuery,
  SearchSuggestion,
} from './utils/searchFilter';
import { 
  addVaultSearchHistory, 
  getVaultViewerResumeSession, 
  saveVaultViewerResumeSession 
} from './utils/vaultHistory';
import { FileManagerModal, FileManagerModalMode } from './components/FileManagerModal';
import { 
  renamePathOnDisk, 
  movePathsOnDisk, 
  createFolderOnDisk, 
  deletePathsOnDisk, 
  revealPathInFileManager 
} from './utils/fileManager';

import { 
  Folder, 
  Upload, 
  Globe, 
  Copy, 
  Sparkles, 
  Filter, 
  X, 
  HardDrive, 
  Lock, 
  PanelLeftOpen, 
  Layers, 
  ChevronLeft, 
  ChevronRight,
  LayoutGrid,
  List,
  Columns3,
  Check,
  Search,
  Clock,
  HelpCircle,
  ArrowUpToLine,
  ArrowDownToLine
} from 'lucide-react';

const SORT_OPTIONS: { field: SortField; order: SortOrder; label: string }[] = [
  { field: 'dateAdded', order: 'desc', label: 'Date Added (Newest)' },
  { field: 'dateAdded', order: 'asc', label: 'Date Added (Oldest)' },
  { field: 'name', order: 'asc', label: 'Name (A to Z)' },
  { field: 'name', order: 'desc', label: 'Name (Z to A)' },
  { field: 'size', order: 'desc', label: 'File Size (Largest)' },
  { field: 'size', order: 'asc', label: 'File Size (Smallest)' },
  { field: 'resolution', order: 'desc', label: 'Resolution (Highest)' },
  { field: 'rating', order: 'desc', label: 'Rating (Highest)' },
  { field: 'viewCount', order: 'desc', label: 'Most Viewed' },
  { field: 'lastViewedAt', order: 'desc', label: 'Recently Viewed' },
  { field: 'tagCount', order: 'desc', label: 'Tag Count (Most)' },
];

export default function App() {
  // Persistent Settings
  const [settings, setSettings] = useState<ViewerSettings>(() => loadSettings());

  // Persistent Images
  const [images, setImages] = useState<ImageItem[]>(() => loadImages());

  // Persistent Vaults System
  const [vaults, setVaults] = useState<Vault[]>(() => loadVaults());
  const [activeVaultId, setActiveVaultId] = useState<string | null>(() => {
    const saved = loadActiveVaultId();
    if (saved) return saved;
    const initialVaults = loadVaults();
    return initialVaults.find((v) => v.isDefault)?.id || initialVaults[0]?.id || null;
  });

  // Vault-Specific Viewer Resume Session
  const [resumeSession, setResumeSession] = useState<ViewerResumeSession | null>(() =>
    getVaultViewerResumeSession(
      (() => {
        const saved = loadActiveVaultId();
        if (saved) return saved;
        const initialVaults = loadVaults();
        return initialVaults.find((v) => v.isDefault)?.id || initialVaults[0]?.id || null;
      })()
    )
  );
  const pendingResumeImageIdRef = useRef<string | null>(null);

  // Sync resumeSession whenever activeVaultId switches
  useEffect(() => {
    setResumeSession(getVaultViewerResumeSession(activeVaultId));
  }, [activeVaultId]);
  const [isRecursiveSubfolders, setIsRecursiveSubfolders] = useState<boolean>(true);

  // File Manager Modal & Toast State
  const [fileManagerModal, setFileManagerModal] = useState<FileManagerModalMode | null>(null);
  const [toastNotice, setToastNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const targetUploadFolderRef = useRef<string | null>(null);
  const gallerySearchInputRef = useRef<HTMLInputElement>(null);
  const mainScrollRef = useRef<HTMLElement>(null);
  const [isSearchFocused, setIsSearchFocused] = useState<boolean>(false);
  const [isOnlineMode, setIsOnlineMode] = useState<boolean>(false);

  const showToast = (msg: string) => {
    setToastNotice(msg);
    setTimeout(() => setToastNotice(null), 3500);
  };

  const vaultsRef = useRef(vaults);
  vaultsRef.current = vaults;
  const imagesRef = useRef(images);
  imagesRef.current = images;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const activeVaultIdRef = useRef(activeVaultId);
  activeVaultIdRef.current = activeVaultId;

  // Single shared local database synchronization between AppImage browser mode & native desktop app
  useEffect(() => {
    initDatabaseSync({
      onDataLoaded: (data) => {
        let idMapping: Record<string, string> = {};
        if (data.vaults && data.vaults.length > 0) {
          const dedup = deduplicateVaults(data.vaults, data.images || []);
          idMapping = dedup.idMapping;
          setVaults((prev) => {
            const map = new Map<string, Vault>();
            prev.forEach((v) => map.set(v.id, v));
            dedup.canonicalVaults.forEach((v) => {
              const existing = map.get(v.id) || {};
              map.set(v.id, { ...existing, ...v });
            });
            const merged = Array.from(map.values());
            return deduplicateVaults(merged, data.images || []).canonicalVaults;
          });
        }
        if (data.activeVaultId !== undefined && data.activeVaultId !== null) {
          const remappedActiveId = idMapping[data.activeVaultId] || data.activeVaultId;
          setActiveVaultId(remappedActiveId);
        } else if (!activeVaultIdRef.current && data.vaults && data.vaults.length > 0) {
          const defaultVault = data.vaults.find((v) => v.isDefault) || data.vaults[0];
          setActiveVaultId(defaultVault.id);
        }
        if (data.images && data.images.length > 0) {
          setImages((prev) => {
            let norm = normalizeImageEndpoints(data.images);
            if (Object.keys(idMapping).length > 0) {
              norm = norm.map((img: ImageItem) => {
                if (img.vaultId && idMapping[img.vaultId]) {
                  return { ...img, vaultId: idMapping[img.vaultId] };
                }
                return img;
              });
            }
            const map = new Map();
            const getKey = (img: ImageItem) => {
              const vId = (img.vaultId && idMapping[img.vaultId]) ? idMapping[img.vaultId] : img.vaultId;
              if (vId && img.relativePath) {
                return `vault:${vId}:${img.relativePath.toLowerCase()}`;
              }
              return img.src || img.id;
            };
            norm.forEach((img) => map.set(getKey(img), img));
            prev.forEach((img) => {
              const key = getKey(img);
              if (!map.has(key)) {
                const remappedVId = (img.vaultId && idMapping[img.vaultId]) ? idMapping[img.vaultId] : img.vaultId;
                map.set(key, remappedVId !== img.vaultId ? { ...img, vaultId: remappedVId } : img);
              }
            });
            return Array.from(map.values());
          });
        }
        if (data.settings) {
          setSettings((prev) => ({ ...prev, ...data.settings }));
        }
      },
      getCurrentState: () => ({
        vaults: vaultsRef.current,
        images: imagesRef.current,
        settings: settingsRef.current,
        activeVaultId: activeVaultIdRef.current,
      }),
    });
  }, []);

  // Save changes to localStorage automatically ("everything user changes app remembers")
  useEffect(() => {
    saveImages(images);
  }, [images]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveVaults(vaults);
  }, [vaults]);

  useEffect(() => {
    saveActiveVaultId(activeVaultId);
  }, [activeVaultId]);

  // Locked vaults: session-unlocked PIN comparison values
  const [vaultUnlockState, setVaultUnlockState] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    loadVaults().forEach((v) => {
      if (isVaultUnlocked(v)) initial[v.id] = true;
    });
    return initial;
  });
  const [vaultPinInput, setVaultPinInput] = useState<string>('');
  const [vaultPinError, setVaultPinError] = useState<string>('');
  const [isVerifyingPin, setIsVerifyingPin] = useState<boolean>(false);
  const [unlockFlash, setUnlockFlash] = useState<string>('');

  // Unlocked vaults set
  const unlockedVaultIds = useMemo(() => {
    const set = new Set<string>();
    vaults.forEach((v) => {
      if (isVaultUnlocked(v, vaultUnlockState)) {
        set.add(v.id);
      }
    });
    return set;
  }, [vaults, vaultUnlockState]);

  // Images strictly accessible in the app (excluding all content from locked vaults)
  const visibleImages = useMemo(() => {
    return images.filter((img) => !img.vaultId || unlockedVaultIds.has(img.vaultId));
  }, [images, unlockedVaultIds]);

  // Active Vault Scoped Images: strictly scopes media, counters, folders, categories, and tags to activeVaultId
  const activeVaultImages = useMemo(() => {
    if (!activeVaultId) return visibleImages;
    return visibleImages.filter((img) => img.vaultId === activeVaultId);
  }, [visibleImages, activeVaultId]);

  // Derived folders list (subfolders only, excluding the canonical root) scoped to active vault
  const folders = useMemo(() => {
    const set = new Set<string>();
    activeVaultImages.forEach((img) => {
      if (img.folder && img.folder.trim().toLowerCase() !== 'root') {
        set.add(img.folder);
      }
    });
    return Array.from(set).sort();
  }, [activeVaultImages]);

  // Derived categories list scoped to active vault
  const categories = useMemo(() => {
    const set = new Set<string>(settings.customCategories || DEFAULT_CATEGORIES);
    activeVaultImages.forEach((img) => {
      if (img.category) set.add(img.category);
    });
    return Array.from(set);
  }, [activeVaultImages, settings.customCategories]);

  // Filtering states
  const [activeFolder, setActiveFolder] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [selectedTagNames, setSelectedTagNames] = useState<string[]>([]);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState<boolean>(false);
  const [activeFormat, setActiveFormat] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [stackedQueries, setStackedQueries] = useState<string[]>([]);

  // Sorting
  const [sortField, setSortField] = useState<SortField>(() => settings.sortField || 'dateAdded');
  const [sortOrder, setSortOrder] = useState<SortOrder>(() => settings.sortOrder || 'desc');

  // Selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Fullscreen Viewer state
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  // Modals & UI States
  const [isSidebarMobileOpen, setIsSidebarMobileOpen] = useState<boolean>(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(
    () => localStorage.getItem('vf_sidebar_collapsed') === 'true'
  );
  const [highlightedImageId, setHighlightedImageId] = useState<string | null>(null);
  const [showHistoryOnly, setShowHistoryOnly] = useState<boolean>(false);
  const [galleryMode, setGalleryMode] = useState<'infinite' | 'paginated'>(
    () => settings.galleryMode || 'infinite'
  );
  const [itemsPerPage, setItemsPerPage] = useState<number>(() => settings.itemsPerPage || 50);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [infiniteLoadedCount, setInfiniteLoadedCount] = useState<number>(
    () => settings.itemsPerPage || 50
  );

  const [isVaultModalOpen, setIsVaultModalOpen] = useState<boolean>(false);
  const [isGalleryDlOpen, setIsGalleryDlOpen] = useState<boolean>(false);
  const [isDuplicatesOpen, setIsDuplicatesOpen] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isTagManagerOpen, setIsTagManagerOpen] = useState<boolean>(false);
  const [isSearchDropdownOpen, setIsSearchDropdownOpen] = useState<boolean>(false);
  const [isSearchHelpOpen, setIsSearchHelpOpen] = useState<boolean>(false);
  const [isAutocompleteOpen, setIsAutocompleteOpen] = useState<boolean>(false);
  const [autocompleteSuggestions, setAutocompleteSuggestions] = useState<SearchSuggestion[]>([]);
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState<number>(0);
  const [taggingItem, setTaggingItem] = useState<ImageItem | null>(null);
  const [isBulkTagOpen, setIsBulkTagOpen] = useState<boolean>(false);

  // Global Context Menu
  const [contextMenu, setContextMenu] = useState<ContextMenuState>({
    visible: false,
    x: 0,
    y: 0,
    targetType: 'canvas',
    selectedIds: [],
  });

  const [folderViewMode, setFolderViewMode] = useState<'tree' | 'list'>(
    () => settings.folderViewMode || 'tree'
  );

  const scrollToTop = useCallback(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const scrollToBottom = useCallback(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({
        top: mainScrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, []);

  const handleSelectGalleryMode = (mode: 'infinite' | 'paginated') => {
    setGalleryMode(mode);
    setSettings((prev) => ({ ...prev, galleryMode: mode }));
  };

  const handleSortChange = (field: SortField, order: SortOrder) => {
    setSortField(field);
    setSortOrder(order);
    setSettings((prev) => ({ ...prev, sortField: field, sortOrder: order }));
  };

  const handleToggleFolderViewMode = () => {
    setFolderViewMode((prev) => {
      const next = prev === 'tree' ? 'list' : 'tree';
      setSettings((s) => ({ ...s, folderViewMode: next }));
      return next;
    });
  };

  const handleUpdateSetting = <K extends keyof ViewerSettings>(key: K, value: ViewerSettings[K]) => {
    setSettings((prev) => {
      const updated = { ...prev, [key]: value };
      saveSettings(updated);
      return updated;
    });
  };

  // Persist sidebar collapsed state
  useEffect(() => {
    localStorage.setItem('vf_sidebar_collapsed', String(isSidebarCollapsed));
  }, [isSidebarCollapsed]);

  // Global keyboard shortcuts (Ctrl+B: toggle sidebar, Ctrl+S & /: focus gallery search)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+S / Cmd+S search shortcut
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        gallerySearchInputRef.current?.focus();
        gallerySearchInputRef.current?.select();
        return;
      }
      // '/' search shortcut when not typing in an input
      if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) {
        e.preventDefault();
        gallerySearchInputRef.current?.focus();
        gallerySearchInputRef.current?.select();
        return;
      }
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;
      if (e.key === 'Home') {
        e.preventDefault();
        scrollToTop();
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        scrollToBottom();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'b' || e.key === 'B')) {
        e.preventDefault();
        setIsSidebarCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Sync settings updates
  useEffect(() => {
    if (settings.galleryMode) setGalleryMode(settings.galleryMode);
    if (settings.itemsPerPage) setItemsPerPage(settings.itemsPerPage);
  }, [settings.galleryMode, settings.itemsPerPage]);

  // Reset pagination / infinite load count when filters change
  useEffect(() => {
    setCurrentPage(1);
    setInfiniteLoadedCount(itemsPerPage);
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [
    activeVaultId,
    activeFolder,
    activeCategory,
    activeFormat,
    showFavoritesOnly,
    showHistoryOnly,
    selectedTagNames,
    searchQuery,
    sortField,
    sortOrder,
    itemsPerPage,
  ]);

  // Filtered & Sorted Images (from activeVaultImages)
  const filteredImages = useMemo(() => {
    let result = [...activeVaultImages];

    // Folder filter (with recursive subfolder support)
    if (activeFolder) {
      if (isRecursiveSubfolders) {
        result = result.filter((img) => isFolderMatching(img.folder, activeFolder, true));
      } else {
        result = result.filter((img) => img.folder === activeFolder);
      }
    }

    // Category filter
    if (activeCategory && activeCategory !== 'All') {
      if (activeCategory === 'Favorites') {
        result = result.filter((img) => img.isFavorite);
      } else {
        result = result.filter(
          (img) => img.category.toLowerCase() === activeCategory.toLowerCase()
        );
      }
    }

    // Favorites only toggle
    if (showFavoritesOnly) {
      result = result.filter((img) => img.isFavorite);
    }

    // Recently viewed history toggle
    if (showHistoryOnly) {
      result = result.filter(
        (img) => (img.viewCount && img.viewCount > 0) || (img.lastViewedAt && img.lastViewedAt > 0)
      );
    }

    // Format filter
    if (activeFormat) {
      if (activeFormat === 'animated') {
        result = result.filter(
          (img) =>
            img.isAnimated ||
            img.format === 'gif' ||
            img.format === 'apng' ||
            img.format === 'mp4' ||
            img.format === 'webm' ||
            (img.format === 'webp' && (img.animationType === 'webp' || img.name.toLowerCase().includes('anim'))) ||
            (img.format === 'svg' && img.animationType === 'svg') ||
            (img.tags && img.tags.some((t) => t.name.toLowerCase() === 'animated'))
        );
      } else {
        result = result.filter((img) => img.format.toLowerCase() === activeFormat.toLowerCase());
      }
    }

    // Booru Tag filters (AND condition)
    if (selectedTagNames.length > 0) {
      result = result.filter((img) =>
        selectedTagNames.every((selTag) =>
          img.tags.some((t) => t.name.toLowerCase() === selTag.toLowerCase())
        )
      );
    }

    // Upgraded multi-token search engine with booru negation (-viewed, -fav, -animated, rating:>=4, format:, folder:, quotes)
    if (stackedQueries.length > 0) {
      for (const sq of stackedQueries) {
        if (sq.trim()) {
          result = filterImagesByQuery(result, sq);
        }
      }
    }
    if (searchQuery.trim()) {
      result = filterImagesByQuery(result, searchQuery);
    }

    // Sorting
    result.sort((a, b) => {
      let comp = 0;
      switch (sortField) {
        case 'name':
          comp = a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
          break;
        case 'size':
          comp = a.size - b.size;
          break;
        case 'resolution':
          comp = a.width * a.height - b.width * b.height;
          break;
        case 'rating':
          comp = a.rating - b.rating;
          break;
        case 'tagCount':
          comp = a.tags.length - b.tags.length;
          break;
        case 'viewCount':
          comp = (a.viewCount || 0) - (b.viewCount || 0);
          break;
        case 'lastViewedAt':
          comp = (a.lastViewedAt || 0) - (b.lastViewedAt || 0);
          break;
        case 'dateAdded':
        default:
          comp = a.dateAdded - b.dateAdded;
          break;
      }
      return sortOrder === 'desc' ? -comp : comp;
    });

    return result;
  }, [
    activeVaultImages,
    activeFolder,
    isRecursiveSubfolders,
    activeCategory,
    showFavoritesOnly,
    showHistoryOnly,
    activeFormat,
    selectedTagNames,
    searchQuery,
    sortField,
    sortOrder,
  ]);

  // All distinct tags across the active vault for suggestions
  const allExistingTags = useMemo(() => {
    const map = new Map<string, ImageTag>();
    activeVaultImages.forEach((img) => {
      img.tags.forEach((t) => {
        if (!map.has(t.name.toLowerCase())) {
          map.set(t.name.toLowerCase(), t);
        }
      });
    });
    return Array.from(map.values());
  }, [activeVaultImages]);

  // Pagination & Infinite Scroll Slicing
  const totalPages = Math.max(1, Math.ceil(filteredImages.length / itemsPerPage));

  const handlePageChange = useCallback((targetPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, targetPage));
    setCurrentPage(clamped);
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [totalPages]);

  const displayedImages = useMemo(() => {
    if (galleryMode === 'paginated') {
      const start = (currentPage - 1) * itemsPerPage;
      return filteredImages.slice(start, start + itemsPerPage);
    } else {
      return filteredImages.slice(0, infiniteLoadedCount);
    }
  }, [filteredImages, galleryMode, currentPage, itemsPerPage, infiniteLoadedCount]);

  const handleMainScroll = (e: React.UIEvent<HTMLElement>) => {
    if (galleryMode !== 'infinite') return;
    const target = e.currentTarget;
    if (target.scrollHeight - target.scrollTop - target.clientHeight < 350) {
      if (infiniteLoadedCount < filteredImages.length) {
        setInfiniteLoadedCount((prev) => Math.min(filteredImages.length, prev + itemsPerPage));
      }
    }
  };

  // Selection handlers
  const handleSelectImage = useCallback((item: ImageItem, isMulti: boolean, isRange: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (isRange && prev.size > 0) {
        // Range selection between last selected and current
        const currentIdx = filteredImages.findIndex((i) => i.id === item.id);
        const lastSelectedId = Array.from(prev)[prev.size - 1];
        const lastIdx = filteredImages.findIndex((i) => i.id === lastSelectedId);
        if (currentIdx !== -1 && lastIdx !== -1) {
          const start = Math.min(currentIdx, lastIdx);
          const end = Math.max(currentIdx, lastIdx);
          for (let i = start; i <= end; i++) {
            next.add(filteredImages[i].id);
          }
        }
      } else if (isMulti) {
        if (next.has(item.id)) {
          next.delete(item.id);
        } else {
          next.add(item.id);
        }
      } else {
        next.clear();
        next.add(item.id);
      }
      return next;
    });
  }, [filteredImages]);

  const handleSelectAll = () => {
    setSelectedIds(new Set(filteredImages.map((i) => i.id)));
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleInvertSelection = () => {
    const next = new Set<string>();
    filteredImages.forEach((img) => {
      if (!selectedIds.has(img.id)) {
        next.add(img.id);
      }
    });
    setSelectedIds(next);
  };

  // Image manipulation handlers
  const handleToggleFavorite = (id: string) => {
    setImages((prev) =>
      prev.map((img) => (img.id === id ? { ...img, isFavorite: !img.isFavorite } : img))
    );
  };

  const handleSaveTags = (id: string, tags: ImageTag[]) => {
    setImages((prev) =>
      prev.map((img) => (img.id === id ? { ...img, tags } : img))
    );
  };

  const handleApplyBulkTags = (tagsToAdd: ImageTag[], removeTagNames: string[]) => {
    const toRemoveSet = new Set(removeTagNames.map((n) => n.toLowerCase()));

    setImages((prev) =>
      prev.map((img) => {
        if (!selectedIds.has(img.id)) return img;

        let updatedTags = img.tags.filter((t) => !toRemoveSet.has(t.name.toLowerCase()));

        tagsToAdd.forEach((addTag) => {
          if (!updatedTags.some((t) => t.name.toLowerCase() === addTag.name.toLowerCase())) {
            updatedTags.push(addTag);
          }
        });

        return { ...img, tags: updatedTags };
      })
    );
  };

  const handleBulkChangeCategory = (category: string) => {
    setImages((prev) =>
      prev.map((img) => (selectedIds.has(img.id) ? { ...img, category } : img))
    );
  };

  const handleBulkMoveFolder = (folder: string) => {
    setImages((prev) =>
      prev.map((img) => (selectedIds.has(img.id) ? { ...img, folder } : img))
    );
  };

  const handleBulkToggleFavorite = () => {
    setImages((prev) =>
      prev.map((img) =>
        selectedIds.has(img.id) ? { ...img, isFavorite: !img.isFavorite } : img
      )
    );
  };

  const handleCreateTagCategory = (newCategory: CustomTagCategory) => {
    const updatedCategories = [...settings.customTagCategories, newCategory];
    handleUpdateSetting('customTagCategories', updatedCategories);
  };

  const handleUpdateCategory = (categoryId: string, updated: Partial<CustomTagCategory>) => {
    const normOldId = categoryId.toLowerCase();
    const updatedCategories = settings.customTagCategories.map((c) => {
      if (c.id.toLowerCase() === normOldId) {
        return { ...c, ...updated };
      }
      return c;
    });
    handleUpdateSetting('customTagCategories', updatedCategories);

    if (updated.id && updated.id.toLowerCase() !== normOldId) {
      const newId = updated.id.toLowerCase();
      setImages((prev) =>
        prev.map((img) => {
          if (activeVaultId && img.vaultId !== activeVaultId) return img;
          if (!img.tags || !img.tags.some((t) => (t.category || 'general').toLowerCase() === normOldId)) return img;
          const updatedTags = img.tags.map((t) =>
            (t.category || 'general').toLowerCase() === normOldId ? { ...t, category: newId } : t
          );
          return { ...img, tags: updatedTags };
        })
      );
    }
  };

  const handleRemoveTagCategory = (categoryId: string) => {
    if (categoryId.toLowerCase() === 'general') return; // Cannot delete General fallback

    // Reassign all tags in active vault belonging to categoryId to 'general'
    setImages((prev) =>
      prev.map((img) => {
        if (activeVaultId && img.vaultId !== activeVaultId) return img;
        if (!img.tags || !img.tags.some((t) => (t.category || 'general').toLowerCase() === categoryId.toLowerCase())) {
          return img;
        }
        const updatedTags = img.tags.map((t) =>
          (t.category || 'general').toLowerCase() === categoryId.toLowerCase()
            ? { ...t, category: 'general' }
            : t
        );
        return { ...img, tags: updatedTags };
      })
    );
    // Remove category from settings
    const updatedCategories = settings.customTagCategories.filter(
      (c) => c.id.toLowerCase() !== categoryId.toLowerCase()
    );
    handleUpdateSetting('customTagCategories', updatedCategories);
  };

  const handleClearCategoryTags = (categoryId: string) => {
    setImages((prev) =>
      prev.map((img) => {
        if (activeVaultId && img.vaultId !== activeVaultId) return img;
        if (!img.tags || !img.tags.some((t) => (t.category || 'general').toLowerCase() === categoryId.toLowerCase())) {
          return img;
        }
        const updatedTags = img.tags.filter(
          (t) => (t.category || 'general').toLowerCase() !== categoryId.toLowerCase()
        );
        return { ...img, tags: updatedTags };
      })
    );
  };

  const handleAddTagToCategory = (tagName: string, categoryId: string, applyToImageIds?: string[]) => {
    const normName = tagName.trim().toLowerCase().replace(/\s+/g, '_');
    if (!normName) return;

    // 1. Add to category predefinedTags in settings
    const updatedCategories = settings.customTagCategories.map((c) => {
      if (c.id.toLowerCase() === categoryId.toLowerCase()) {
        const existing = c.predefinedTags || [];
        if (!existing.includes(normName)) {
          return { ...c, predefinedTags: [...existing, normName] };
        }
      }
      return c;
    });
    handleUpdateSetting('customTagCategories', updatedCategories);

    // 2. If applyToImageIds is provided, attach tag to those images
    if (applyToImageIds && applyToImageIds.length > 0) {
      const targetSet = new Set(applyToImageIds);
      setImages((prev) =>
        prev.map((img) => {
          if (!targetSet.has(img.id)) return img;
          const tags = img.tags || [];
          if (tags.some((t) => t.name.toLowerCase() === normName)) return img;
          return { ...img, tags: [...tags, { name: normName, category: categoryId }] };
        })
      );
    }
  };

  const handleRenameTagGlobally = (oldTagName: string, newTagName: string, categoryId: string) => {
    const normOld = oldTagName.toLowerCase().trim();
    const normNew = newTagName.toLowerCase().trim().replace(/\s+/g, '_');
    if (!normNew || normOld === normNew) return;

    // 1. Update tag name across images in active vault
    setImages((prev) =>
      prev.map((img) => {
        if (activeVaultId && img.vaultId !== activeVaultId) return img;
        if (!img.tags || !img.tags.some((t) => t.name.toLowerCase() === normOld)) return img;
        const updatedTags = img.tags.map((t) =>
          t.name.toLowerCase() === normOld ? { ...t, name: normNew, category: categoryId || t.category } : t
        );
        const seen = new Set<string>();
        const dedupedTags = updatedTags.filter((t) => {
          const k = t.name.toLowerCase();
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
        return { ...img, tags: dedupedTags };
      })
    );

    // 2. Update in category predefinedTags
    const updatedCategories = settings.customTagCategories.map((c) => {
      if (c.id.toLowerCase() === categoryId.toLowerCase() && c.predefinedTags) {
        const updated = c.predefinedTags.map((t) => (t.toLowerCase() === normOld ? normNew : t));
        return { ...c, predefinedTags: Array.from(new Set(updated)) };
      }
      return c;
    });
    handleUpdateSetting('customTagCategories', updatedCategories);

    // 3. Update active filter selections
    setSelectedTagNames((prev) =>
      prev.map((t) => (t.toLowerCase() === normOld ? normNew : t))
    );
  };

  const handleMoveTagCategory = (tagName: string, _fromCategory: string, toCategory: string) => {
    const normName = tagName.toLowerCase();
    setImages((prev) =>
      prev.map((img) => {
        if (activeVaultId && img.vaultId !== activeVaultId) return img;
        if (!img.tags || !img.tags.some((t) => t.name.toLowerCase() === normName)) return img;
        const updatedTags = img.tags.map((t) =>
          t.name.toLowerCase() === normName ? { ...t, category: toCategory } : t
        );
        return { ...img, tags: updatedTags };
      })
    );
  };

  const handleDeleteTagGlobally = (tagName: string, category: string) => {
    const normName = tagName.toLowerCase();
    setImages((prev) =>
      prev.map((img) => {
        if (activeVaultId && img.vaultId !== activeVaultId) return img;
        if (!img.tags || !img.tags.some((t) => t.name.toLowerCase() === normName)) return img;
        const updatedTags = img.tags.filter((t) => t.name.toLowerCase() !== normName);
        return { ...img, tags: updatedTags };
      })
    );
    setSelectedTagNames((prev) => prev.filter((t) => t.toLowerCase() !== normName));

    // Remove from predefinedTags
    const updatedCategories = settings.customTagCategories.map((c) => {
      if (c.id.toLowerCase() === category.toLowerCase() && c.predefinedTags) {
        return { ...c, predefinedTags: c.predefinedTags.filter((t) => t.toLowerCase() !== normName) };
      }
      return c;
    });
    handleUpdateSetting('customTagCategories', updatedCategories);
  };

  const handleDeleteImages = (ids: string[]) => {
    const toDeleteSet = new Set(ids);
    setImages((prev) => prev.filter((img) => !toDeleteSet.has(img.id)));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.delete(id));
      return next;
    });
    if (viewerIndex !== null) {
      setViewerIndex(null);
    }
  };

  const handleUpdateTransforms = (
    id: string,
    updates: { rotation?: number; flipH?: boolean; flipV?: boolean }
  ) => {
    setImages((prev) =>
      prev.map((img) => (img.id === id ? { ...img, ...updates } : img))
    );
  };

  // Upload handlers (Files & Folders)
  const processFiles = async (fileList: FileList, defaultFolder?: string) => {
    const newItems: ImageItem[] = [];
    const discoveredSubfolders = new Set<string>();
    const activeVault = vaults.find((v) => v.id === activeVaultId);

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      if (!file.type.startsWith('image/') && !/\.(jpg|jpeg|png|gif|webp|svg|bmp|avif|ico|tiff|apng|mp4|webm)$/i.test(file.name)) {
        continue;
      }

      const url = URL.createObjectURL(file);
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase() as any;
      const isAnim = ext === 'gif' || ext === 'apng' || ext === 'mp4' || ext === 'webm';

      let folderName = defaultFolder || 'Local Uploads';
      let relativePath = file.name;

      // @ts-ignore
      if (file.webkitRelativePath) {
        // @ts-ignore
        const parts = file.webkitRelativePath.split('/').filter(Boolean);
        if (parts.length > 1) {
          const folderParts = parts.slice(1, -1);
          folderName = folderParts.length > 0 ? folderParts.join('/') : parts[0];
          relativePath = parts.slice(1).join('/') || file.name;
        }
      }

      if (folderName && folderName !== 'Local Uploads') {
        discoveredSubfolders.add(folderName);
      }

      // Detect dimensions
      const dimensions = await new Promise<{ w: number; h: number }>((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.width || 1920, h: img.height || 1080 });
        img.onerror = () => resolve({ w: 1920, h: 1080 });
        img.src = url;
      });

      // Advanced Multi-Algorithm Hashes (pHash, dHash, aHash, exactHash)
      const hashes = await computeMultiHash(url, file.size);

      newItems.push({
        id: `local-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        src: url,
        thumbnailSrc: url,
        size: file.size,
        width: dimensions.w,
        height: dimensions.h,
        format: ext,
        folder: folderName,
        relativePath,
        vaultId: activeVault?.id,
        vaultRootPath: activeVault?.folderPaths[0],
        dateAdded: Date.now(),
        category: isAnim ? 'Animations' : 'Photos',
        tags: [
          { name: ext, category: 'meta' },
          ...(folderName && folderName !== 'Root' && folderName !== 'Images'
            ? [{ name: folderName.toLowerCase().replace(/[^a-z0-9]/g, '_'), category: 'general' }]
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
      });
    }

    if (newItems.length > 0) {
      setImages((prev) => deduplicateImages([...newItems, ...prev]));

      // If active vault, refresh subfolder list & count
      if (activeVault && discoveredSubfolders.size > 0) {
        setVaults((prev) =>
          prev.map((v) => {
            if (v.id !== activeVault.id) return v;
            const merged = Array.from(new Set([...v.subfolders, ...discoveredSubfolders]));
            return {
              ...v,
              subfolders: merged,
              lastSynced: Date.now(),
            };
          })
        );
      }
    }
  };

  // Drag & drop into window
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files, activeFolder || 'Dropped Assets');
    }
  };

  const recordImageView = (id: string) => {
    setImages((prev) =>
      prev.map((img) =>
        img.id === id
          ? {
              ...img,
              viewCount: (img.viewCount || 0) + 1,
              lastViewedAt: Date.now(),
            }
          : img
      )
    );
  };

  // Vault-Specific Viewer Resume Session Tracker
  const updateResumeSession = useCallback(
    (img: ImageItem | undefined | null) => {
      if (!img) return;
      const session: ViewerResumeSession = {
        vaultId: activeVaultId,
        imageId: img.id,
        imageName: img.name,
        timestamp: Date.now(),
        searchQuery,
        activeCategory,
        activeFolder,
        selectedTagNames,
        activeFormat,
        showFavoritesOnly,
        showHistoryOnly,
      };
      saveVaultViewerResumeSession(activeVaultId, session);
      setResumeSession(session);
    },
    [
      activeVaultId,
      searchQuery,
      activeCategory,
      activeFolder,
      selectedTagNames,
      activeFormat,
      showFavoritesOnly,
      showHistoryOnly,
    ]
  );

  // Resume Viewer Session (Continuing where user left off with associated filters)
  const handleResumeViewer = useCallback(() => {
    const session = getVaultViewerResumeSession(activeVaultId);
    if (!session || !session.imageId) return;

    // Restore associated filtering
    setSearchQuery(session.searchQuery || '');
    setActiveCategory(session.activeCategory || null);
    setActiveFolder(session.activeFolder || null);
    setSelectedTagNames(session.selectedTagNames || []);
    setActiveFormat(session.activeFormat || null);
    setShowFavoritesOnly(session.showFavoritesOnly || false);
    setShowHistoryOnly(session.showHistoryOnly || false);

    // If current filters match and image is currently in filteredImages, open directly
    const currentIdx = filteredImages.findIndex((img) => img.id === session.imageId);
    if (
      searchQuery === (session.searchQuery || '') &&
      activeCategory === (session.activeCategory || null) &&
      activeFolder === (session.activeFolder || null) &&
      JSON.stringify(selectedTagNames) === JSON.stringify(session.selectedTagNames || []) &&
      activeFormat === (session.activeFormat || null) &&
      showFavoritesOnly === (session.showFavoritesOnly || false) &&
      showHistoryOnly === (session.showHistoryOnly || false) &&
      currentIdx !== -1
    ) {
      setViewerIndex(currentIdx);
      pendingResumeImageIdRef.current = null;
    } else {
      pendingResumeImageIdRef.current = session.imageId;
    }
  }, [
    activeVaultId,
    filteredImages,
    searchQuery,
    activeCategory,
    activeFolder,
    selectedTagNames,
    activeFormat,
    showFavoritesOnly,
    showHistoryOnly,
  ]);

  // Effect to resolve pending resume target when filteredImages re-computes
  useEffect(() => {
    if (pendingResumeImageIdRef.current) {
      const targetId = pendingResumeImageIdRef.current;
      const idx = filteredImages.findIndex((img) => img.id === targetId);
      if (idx !== -1) {
        setViewerIndex(idx);
        pendingResumeImageIdRef.current = null;
      } else if (filteredImages.length > 0) {
        const inVault = activeVaultImages.some((img) => img.id === targetId);
        if (!inVault) {
          setViewerIndex(0);
          pendingResumeImageIdRef.current = null;
        }
      }
    }
  }, [filteredImages, activeVaultImages]);

  // Open viewer at specific image item
  const handleOpenViewer = (item: ImageItem) => {
    const idx = filteredImages.findIndex((i) => i.id === item.id);
    if (idx !== -1) {
      recordImageView(item.id);
      updateResumeSession(item);
      if (galleryMode === 'paginated') {
        setCurrentPage(Math.floor(idx / itemsPerPage) + 1);
      }
      setViewerIndex(idx);
    }
  };

  // Context Menu trigger for image items
  const handleContextMenu = (e: React.MouseEvent, item: ImageItem) => {
    e.preventDefault();
    e.stopPropagation();
    let currentSelected = selectedIds;
    if (!selectedIds.has(item.id)) {
      currentSelected = new Set([item.id]);
      setSelectedIds(currentSelected);
    }
    const isMulti = currentSelected.size > 1;
    setContextMenu({
      visible: true,
      x: e.clientX,
      y: e.clientY,
      targetType: isMulti ? 'selection' : 'image',
      targetItem: item,
      selectedIds: Array.from(currentSelected),
    });
  };

  // Context Menu trigger for folders, vaults, and background canvas
  const handleTargetContextMenu = (
    e: React.MouseEvent,
    target: { type: 'folder' | 'vault' | 'canvas'; folder?: string; vault?: Vault }
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      visible: true,
      x: e.clientX,
      y: e.clientY,
      targetType: target.type,
      targetFolder: target.folder,
      targetVault: target.vault,
      selectedIds: Array.from(selectedIds),
    });
  };

  // Local File System Actions (Rename, Move, Create, Delete, Reveal)
  const handleRenameFileOnDisk = async (item: ImageItem, newName: string) => {
    const oldDiskPath = (item as any).fullPath || (item.vaultRootPath && item.relativePath ? `${item.vaultRootPath}/${item.relativePath}` : null);
    let newDiskPath = oldDiskPath;
    if (oldDiskPath) {
      const dir = oldDiskPath.substring(0, oldDiskPath.lastIndexOf('/'));
      newDiskPath = `${dir}/${newName}`;
      await renamePathOnDisk(oldDiskPath, newDiskPath);
    }
    setImages((prev) =>
      prev.map((img) => {
        if (img.id !== item.id) return img;
        const updatedRel = img.relativePath ? img.relativePath.replace(/[^/\\]+$/, newName) : newName;
        return {
          ...img,
          name: newName,
          relativePath: updatedRel,
          src: img.src.startsWith('/api/media?path=') && newDiskPath
            ? `/api/media?path=${encodeURIComponent(newDiskPath)}`
            : img.src,
          fullPath: newDiskPath || (img as any).fullPath,
        };
      })
    );
    showToast(`Renamed file to "${newName}"`);
  };

  const handleRenameFolderOnDisk = async (oldFolderPath: string, newFolderName: string) => {
    const activeVault = vaults.find((v) => v.id === activeVaultId);
    if (activeVault && activeVault.paths && activeVault.paths[0]) {
      const parentDir = activeVault.paths[0];
      const oldDiskPath = `${parentDir}/${oldFolderPath}`;
      const parentSub = oldFolderPath.includes('/') ? oldFolderPath.substring(0, oldFolderPath.lastIndexOf('/')) : '';
      const newSubfolder = parentSub ? `${parentSub}/${newFolderName}` : newFolderName;
      const newDiskPath = `${parentDir}/${newSubfolder}`;
      await renamePathOnDisk(oldDiskPath, newDiskPath);

      setImages((prev) =>
        prev.map((img) => {
          if (img.folder !== oldFolderPath && !img.relativePath?.startsWith(oldFolderPath + '/')) return img;
          const updatedFolder = img.folder === oldFolderPath ? newSubfolder : img.folder.replace(new RegExp(`^${oldFolderPath}/`), `${newSubfolder}/`);
          const updatedRel = img.relativePath ? img.relativePath.replace(new RegExp(`^${oldFolderPath}(/|$)`), `${newSubfolder}$1`) : undefined;
          const newFull = img.vaultRootPath && updatedRel ? `${img.vaultRootPath}/${updatedRel}` : (img as any).fullPath;
          return {
            ...img,
            folder: updatedFolder,
            relativePath: updatedRel,
            src: img.src.startsWith('/api/media?path=') && newFull ? `/api/media?path=${encodeURIComponent(newFull)}` : img.src,
            fullPath: newFull,
          };
        })
      );

      setVaults((prev) =>
        prev.map((v) => {
          if (v.id !== activeVault.id) return v;
          const updatedSubs = (v.subfolders || []).map((s) => (s === oldFolderPath ? newSubfolder : s.replace(new RegExp(`^${oldFolderPath}/`), `${newSubfolder}/`)));
          return { ...v, subfolders: updatedSubs };
        })
      );

      if (activeFolder === oldFolderPath) setActiveFolder(newSubfolder);
      showToast(`Renamed folder to "${newFolderName}"`);
    } else {
      setImages((prev) => prev.map((img) => (img.folder === oldFolderPath ? { ...img, folder: newFolderName } : img)));
      if (activeFolder === oldFolderPath) setActiveFolder(newFolderName);
      showToast(`Renamed folder to "${newFolderName}"`);
    }
  };

  const handleCreateFolderOnDisk = async (parentFolder: string, folderName: string) => {
    const activeVault = vaults.find((v) => v.id === activeVaultId);
    const parentDir = activeVault?.paths?.[0] || '';
    const targetParent = parentFolder ? `${parentDir}/${parentFolder}` : parentDir;
    const relNewFolder = parentFolder ? `${parentFolder}/${folderName}` : folderName;

    if (parentDir) {
      await createFolderOnDisk(targetParent, folderName);
      if (activeVault) {
        setVaults((prev) =>
          prev.map((v) => {
            if (v.id !== activeVault.id) return v;
            const subs = new Set(v.subfolders || []);
            subs.add(relNewFolder);
            return { ...v, subfolders: Array.from(subs).sort() };
          })
        );
      }
    }
    setActiveFolder(relNewFolder);
    showToast(`Created folder "${folderName}"`);
  };

  const handleMoveFilesOnDisk = async (items: ImageItem[], destinationFolder: string) => {
    const activeVault = vaults.find((v) => v.id === activeVaultId);
    const rootDir = activeVault?.paths?.[0] || '';
    const destDir = rootDir ? `${rootDir}/${destinationFolder}` : '';

    const diskPaths: string[] = [];
    const itemIds = new Set(items.map((i) => i.id));

    items.forEach((item) => {
      const p = (item as any).fullPath || (item.vaultRootPath && item.relativePath ? `${item.vaultRootPath}/${item.relativePath}` : null);
      if (p) diskPaths.push(p);
    });

    if (destDir && diskPaths.length > 0) {
      await movePathsOnDisk(diskPaths, destDir);
    }

    setImages((prev) =>
      prev.map((img) => {
        if (!itemIds.has(img.id)) return img;
        const newRel = destinationFolder ? `${destinationFolder}/${img.name}` : img.name;
        const newFull = img.vaultRootPath ? `${img.vaultRootPath}/${newRel}` : (img as any).fullPath;
        return {
          ...img,
          folder: destinationFolder,
          relativePath: newRel,
          src: img.src.startsWith('/api/media?path=') && newFull ? `/api/media?path=${encodeURIComponent(newFull)}` : img.src,
          fullPath: newFull,
        };
      })
    );

    if (activeVault) {
      setVaults((prev) =>
        prev.map((v) => {
          if (v.id !== activeVault.id) return v;
          const subs = new Set(v.subfolders || []);
          subs.add(destinationFolder);
          return { ...v, subfolders: Array.from(subs).sort() };
        })
      );
    }
    showToast(`Moved ${items.length} file(s) to "${destinationFolder}"`);
  };

  const handleMoveFolderOnDisk = async (folderPath: string, destinationFolder: string) => {
    const activeVault = vaults.find((v) => v.id === activeVaultId);
    const rootDir = activeVault?.paths?.[0] || '';
    if (rootDir) {
      const sourceDir = `${rootDir}/${folderPath}`;
      const destDir = `${rootDir}/${destinationFolder}`;
      await movePathsOnDisk([sourceDir], destDir);
    }
    const folderBase = folderPath.split(/[/\\]/).pop() || folderPath;
    const newTarget = destinationFolder ? `${destinationFolder}/${folderBase}` : folderBase;

    setImages((prev) =>
      prev.map((img) => {
        if (img.folder !== folderPath && !img.relativePath?.startsWith(folderPath + '/')) return img;
        const updatedFolder = img.folder === folderPath ? newTarget : img.folder.replace(new RegExp(`^${folderPath}/`), `${newTarget}/`);
        const updatedRel = img.relativePath ? img.relativePath.replace(new RegExp(`^${folderPath}(/|$)`), `${newTarget}$1`) : undefined;
        return { ...img, folder: updatedFolder, relativePath: updatedRel };
      })
    );
    showToast(`Moved folder to "${newTarget}"`);
  };

  const handleDeleteFolderOnDisk = async (folderPath: string) => {
    if (!window.confirm(`Delete folder "${folderPath}" and all images inside?`)) return;
    const activeVault = vaults.find((v) => v.id === activeVaultId);
    const rootDir = activeVault?.paths?.[0] || '';
    if (rootDir) {
      const targetDir = `${rootDir}/${folderPath}`;
      await deletePathsOnDisk([targetDir]);
    }

    setImages((prev) => prev.filter((img) => img.folder !== folderPath && !img.relativePath?.startsWith(folderPath + '/')));
    if (activeVault) {
      setVaults((prev) =>
        prev.map((v) => {
          if (v.id !== activeVault.id) return v;
          return { ...v, subfolders: (v.subfolders || []).filter((s) => s !== folderPath && !s.startsWith(folderPath + '/')) };
        })
      );
    }
    if (activeFolder === folderPath) setActiveFolder(null);
    showToast(`Deleted folder "${folderPath}"`);
  };

  const handleReveal = (pathStr: string) => {
    revealPathInFileManager(pathStr);
  };

  // Rescan vault: leverages backend /api/scan when running against server
  const handleRescanVault = async (vaultId: string) => {
    const vault = vaults.find((v) => v.id === vaultId);
    if (!vault) return;

    const taskId = `scan-${vault.id}`;
    const existingTask = taskManager.getTask(taskId);
    if (existingTask && existingTask.status === 'running') {
      showToast(`Scan already in progress for "${vault.name}"`);
      return;
    }

    taskManager.register({
      id: taskId,
      title: `Scanning Vault: ${vault.name}`,
      type: 'scan',
      statusText: 'Discovering media files on disk...',
      canPause: true,
      canCancel: true,
    });

    showToast(`Background scan started for "${vault.name}"`);

    try {
      const backendResult = await scanVaultViaBackend(vault, (prog) => {
        taskManager.update(taskId, {
          statusText: `Scanning directories (${prog.filesFound} files, ${prog.subfoldersFound} subfolders)...`,
        });
      });

      if (backendResult && backendResult.files.length >= 0) {
        taskManager.update(taskId, {
          total: backendResult.files.length,
          statusText: `Discovered ${backendResult.files.length} items. Checking cache & computing multi-hashes...`,
        });

        const newItems = await convertServerFilesToItems(
          backendResult.files,
          vault,
          images, // Pass existing images so already-scanned files are instantly reused!
          (idx, total, fileName, isCached) => {
            taskManager.update(taskId, {
              current: idx,
              total,
              statusText: isCached
                ? `Cached ${idx}/${total}: ${fileName || 'item'}`
                : `Hashing ${idx}/${total}: ${fileName || 'item'}...`,
            });
          },
          () => taskManager.pauseCheck(taskId),
          // Progressive batch commit: flush items every 25 files so progress is remembered immediately
          (batch) => {
            setImages((prev) => deduplicateImages([...batch, ...prev]));
          }
        );

        if (taskManager.isStopped(taskId)) {
          showToast(`Vault scan stopped (${newItems.length} items preserved).`);
          return;
        }

        const updatedSubfolders = Array.from(new Set([...vault.subfolders, ...backendResult.subfolders]));
        const updatedVault: Vault = {
          ...vault,
          subfolders: updatedSubfolders,
          lastSynced: Date.now(),
          itemCount: newItems.length,
        };

        setVaults((prev) => prev.map((v) => (v.id === vault.id ? updatedVault : v)));
        setImages((prev) => deduplicateImages([...newItems, ...prev.filter((i) => i.vaultId !== vault.id)]));

        const cachedCount = (newItems as any).cachedCount || 0;
        const newCount = (newItems as any).newCount || 0;
        const completionMsg = `Indexed ${newItems.length} items (${cachedCount} remembered, ${newCount} newly processed).`;
        taskManager.complete(taskId, completionMsg);
        showToast(`Scan complete: ${vault.name} (${newItems.length} items)`);
        return;
      }

      taskManager.complete(taskId, 'Scan finished (no media files found).');
      showToast(`Scan finished: ${vault.name} (0 media files)`);
    } catch (err: any) {
      taskManager.fail(taskId, err?.message || 'Scan failed.');
      showToast(`Scan error on "${vault.name}": ${err?.message || 'Failed'}`);
    }
  };

  // Note: Automatic silent auto-scan on initial load is disabled so no files or demo samples
  // are imported without explicit user intent. Users use the "Rescan / Sync Vault" action.

  // Theme styling class
  const themeClasses = {
    dark: 'bg-[#090d16] text-zinc-200',
    oled: 'bg-black text-zinc-200',
    slate: 'bg-slate-950 text-slate-200',
    studio: 'bg-zinc-900 text-zinc-100',
    light: 'bg-slate-50 text-zinc-800',
  }[settings.theme] || 'bg-[#090d16] text-zinc-200';

  const selectedImagesList = useMemo(() => {
    return activeVaultImages.filter((img) => selectedIds.has(img.id));
  }, [activeVaultImages, selectedIds]);

  // Locked vault gate: active vault requires PIN entry before gallery is usable
  const activeVault = vaults.find((v) => v.id === activeVaultId) || null;
  const isGalleryLocked = Boolean(
    activeVault && isVaultLocked(activeVault) && !vaultUnlockState[activeVault.id]
  );

  const handleUnlockVault = (vaultId: string) => {
    setVaultUnlockState((prev) => ({ ...prev, [vaultId]: true }));
    const v = vaults.find((x) => x.id === vaultId);
    if (v?.pin) {
      try {
        sessionStorage.setItem(`vf_unlock_${vaultId}`, v.pin);
      } catch {}
    }
  };

  const handleLockVault = (vaultId: string) => {
    setVaultUnlockState((prev) => ({ ...prev, [vaultId]: false }));
    try {
      sessionStorage.removeItem(`vf_unlock_${vaultId}`);
    } catch {}
    if (activeVaultId === vaultId) {
      const fallback = vaults.find((v) => v.id !== vaultId && isVaultUnlocked(v, vaultUnlockState));
      setActiveVaultId(fallback ? fallback.id : null);
    }
    showToast('Vault locked.');
  };

  const handleSelectActiveVault = (vaultId: string | null) => {
    if (vaultId) {
      const v = vaults.find((x) => x.id === vaultId);
      if (v && isVaultLocked(v) && !isVaultUnlocked(v, vaultUnlockState)) {
        showToast('Vault is locked. Unlock with PIN first to activate.');
        return;
      }
    }
    setActiveVaultId(vaultId);
    setActiveFolder(null);
    setActiveCategory(null);
    setSelectedTagNames([]);
    setSelectedIds(new Set());
    setSearchQuery('');
  };

  const handleVaultUnlock = async () => {
    if (!activeVault) return;
    setIsVerifyingPin(true);
    const ok = await verifyVaultPin(activeVault, vaultPinInput);
    setIsVerifyingPin(false);
    if (ok) {
      handleUnlockVault(activeVault.id);
      setVaultPinInput('');
      setVaultPinError('');
      setUnlockFlash(`Vault "${activeVault.name}" unlocked`);
      setTimeout(() => setUnlockFlash(''), 2500);
    } else {
      setVaultPinError('Wrong PIN or passphrase.');
    }
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newQuery = e.target.value;
    setSearchQuery(newQuery);

    const caretPos = e.target.selectionStart ?? newQuery.length;
    const suggestions = getSearchSuggestions(
      newQuery,
      caretPos,
      activeVaultImages,
      settings.customTagCategories
    );

    setAutocompleteSuggestions(suggestions);
    setSelectedSuggestionIndex(0);
    setIsAutocompleteOpen(suggestions.length > 0);
    if (suggestions.length > 0) {
      setIsSearchDropdownOpen(false);
    }
  };

  const handleApplySuggestion = (item: SearchSuggestion) => {
    const inputEl = gallerySearchInputRef.current;
    const cursorPos = inputEl?.selectionStart ?? searchQuery.length;
    const textBefore = searchQuery.slice(0, cursorPos);
    const textAfter = searchQuery.slice(cursorPos);

    const wordsBefore = textBefore.split(/\s+/);
    wordsBefore[wordsBefore.length - 1] = item.value;

    const newQuery = (wordsBefore.join(' ') + (textAfter.startsWith(' ') ? '' : ' ') + textAfter).trim();
    setSearchQuery(newQuery);
    setIsAutocompleteOpen(false);

    setTimeout(() => {
      inputEl?.focus();
      const newPos = wordsBefore.join(' ').length + 1;
      inputEl?.setSelectionRange(newPos, newPos);
    }, 10);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (isAutocompleteOpen && autocompleteSuggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedSuggestionIndex((prev) => (prev + 1) % autocompleteSuggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedSuggestionIndex((prev) =>
          prev <= 0 ? autocompleteSuggestions.length - 1 : prev - 1
        );
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const selected = autocompleteSuggestions[selectedSuggestionIndex];
        if (selected) {
          handleApplySuggestion(selected);
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsAutocompleteOpen(false);
        return;
      }
    }

    if (e.key === 'Enter') {
      if (searchQuery.trim()) {
        if (settings.recordSearchHistory !== false) {
          addVaultSearchHistory(activeVaultId, searchQuery.trim());
        }
        setStackedQueries((prev) => (prev.includes(searchQuery.trim()) ? prev : [...prev, searchQuery.trim()]));
        setSearchQuery('');
      }
      setIsSearchDropdownOpen(false);
      setIsAutocompleteOpen(false);
    } else if (e.key === 'Escape') {
      if (isSearchDropdownOpen || isAutocompleteOpen) {
        setIsSearchDropdownOpen(false);
        setIsAutocompleteOpen(false);
      } else if (searchQuery) {
        setSearchQuery('');
      } else {
        gallerySearchInputRef.current?.blur();
      }
    }
  };

  return (
    <div
      id="app-root"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      className={`h-screen max-h-screen w-screen overflow-hidden flex flex-col font-sans select-none ${themeClasses}`}
    >
      {/* Locked-vault gate overlay */}
      {isGalleryLocked && activeVault && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 backdrop-blur-lg">
          <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-950 p-8 text-center shadow-2xl">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-400">
              <Lock className="h-7 w-7" />
            </div>
            <h2 className="text-base font-bold text-white flex items-center justify-center gap-1.5">
              <span className="filter blur-xs select-none font-mono">••••••••</span>
              <span>is Locked</span>
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Enter the vault PIN to reveal its name and browse its contents.
            </p>
            {activeVault.pinHint && (
              <p className="mt-2 text-[11px] text-zinc-500">Hint: {activeVault.pinHint}</p>
            )}
            <input
              type="password"
              autoFocus
              value={vaultPinInput}
              onChange={(e) => setVaultPinInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleVaultUnlock()}
              placeholder="PIN / passphrase"
              className="mt-4 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-center text-sm text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
            />
            {vaultPinError && (
              <p className="mt-2 text-xs text-rose-400">{vaultPinError}</p>
            )}
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={handleVaultUnlock}
                disabled={isVerifyingPin || !vaultPinInput}
                className="flex-1 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-zinc-950 hover:bg-amber-400 disabled:opacity-40"
              >
                Unlock
              </button>
              <button
                type="button"
                onClick={() => setActiveVaultId(null)}
                className="rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-xs font-medium text-zinc-300 hover:bg-zinc-700"
              >
                Browse Others
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unlock success flash */}
      {unlockFlash && (
        <div className="fixed bottom-6 right-6 z-[70] rounded-xl border border-emerald-500/30 bg-emerald-950/90 px-4 py-2.5 text-xs font-medium text-emerald-300 shadow-xl">
          {unlockFlash}
        </div>
      )}

      {/* Top Navbar */}
      <Navbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        sortField={sortField}
        sortOrder={sortOrder}
        onSortChange={(f, o) => {
          setSortField(f);
          setSortOrder(o);
        }}
        onOpenVaultManager={() => setIsVaultModalOpen(true)}
        onOpenGalleryDl={() => setIsGalleryDlOpen(true)}
        onOpenDuplicates={() => setIsDuplicatesOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onUploadFiles={(files) => processFiles(files)}
        onUploadFolder={(files) => processFiles(files)}
        onToggleSidebar={() => {
          if (window.innerWidth < 1024) {
            setIsSidebarMobileOpen((prev) => !prev);
          } else {
            setIsSidebarCollapsed((prev) => !prev);
          }
        }}
        isSidebarCollapsed={isSidebarCollapsed}
        totalImages={activeVaultImages.length}
        activeVaultName={activeVault && isVaultUnlocked(activeVault, vaultUnlockState) ? activeVault.name : undefined}
        navbarButtons={settings.navbarButtons}
        resumeSession={resumeSession}
        onResumeViewer={handleResumeViewer}
      />

      {/* Main Workspace */}
      <div className="flex flex-1 min-h-0 h-[calc(100vh-3rem)] overflow-hidden relative w-full">
        {/* Navigation & Filter Sidebar */}
        <Sidebar
          images={activeVaultImages}
          folders={folders}
          categories={categories}
          vaults={vaults}
          activeVaultId={activeVaultId}
          activeFolder={activeFolder}
          activeCategory={activeCategory}
          selectedTagNames={selectedTagNames}
          customTagCategories={settings.customTagCategories}
          showFavoritesOnly={showFavoritesOnly}
          showHistoryOnly={showHistoryOnly}
          activeFormat={activeFormat}
          isRecursiveSubfolders={isRecursiveSubfolders}
          folderViewMode={folderViewMode}
          onToggleFolderViewMode={handleToggleFolderViewMode}
          onContextMenuTarget={handleTargetContextMenu}
          onSelectFolder={(folder) => {
            if (folder) setStackedQueries(prev => [...prev, `folder:"${folder}"`]);
            else setStackedQueries(prev => prev.filter(q => !q.startsWith('folder:')));
            setActiveFolder(folder);
          }}
          onSelectCategory={(cat) => {
            if (cat && cat !== 'All') {
              if (cat.toLowerCase() === 'animations' || cat.toLowerCase() === 'animated') {
                setStackedQueries(prev => [...prev.filter(q => !q.toLowerCase().startsWith('mediatype:')), 'mediaType:animated']);
              } else if (cat.toLowerCase() === 'photos' || cat.toLowerCase() === 'photo' || cat.toLowerCase() === 'static') {
                setStackedQueries(prev => [...prev.filter(q => !q.toLowerCase().startsWith('mediatype:')), 'mediaType:photo']);
              } else {
                setStackedQueries(prev => [...prev.filter(q => !q.toLowerCase().startsWith('category:')), `category:"${cat}"`]);
              }
            } else {
              setStackedQueries(prev => prev.filter(q => !q.toLowerCase().startsWith('category:') && !q.toLowerCase().startsWith('mediatype:')));
            }
            setActiveCategory(cat);
          }}
          onToggleTagFilter={(tagName) => {
            setSelectedTagNames((prev) =>
              prev.includes(tagName) ? prev.filter((t) => t !== tagName) : [...prev, tagName]
            );
          }}
          onOpenTagManager={() => setIsTagManagerOpen(true)}
          onToggleFavoritesOnly={() => {
            setShowFavoritesOnly(!showFavoritesOnly);
            if (!showFavoritesOnly && showHistoryOnly) setShowHistoryOnly(false);
          }}
          onToggleHistoryOnly={() => {
            setShowHistoryOnly(!showHistoryOnly);
            if (!showHistoryOnly && showFavoritesOnly) setShowFavoritesOnly(false);
          }}
          onSelectFormat={setActiveFormat}
          onAddFolder={(folderName) => {
            setActiveFolder(folderName);
          }}
          onAddCustomCategory={(categoryName) => {
            const updatedCats = [...(settings.customCategories || DEFAULT_CATEGORIES), categoryName];
            setSettings({ ...settings, customCategories: updatedCats });
            setActiveCategory(categoryName);
          }}
          onSelectActiveVault={handleSelectActiveVault}
          onOpenVaultManager={() => setIsVaultModalOpen(true)}
          onRescanVault={handleRescanVault}
          onLockVault={handleLockVault}
          vaultUnlockState={vaultUnlockState}
          onToggleRecursiveSubfolders={() => setIsRecursiveSubfolders(!isRecursiveSubfolders)}
          isOpenMobile={isSidebarMobileOpen}
          onCloseMobile={() => setIsSidebarMobileOpen(false)}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
          isOnlineMode={isOnlineMode}
          onToggleOnlineMode={setIsOnlineMode}
          onOpenGalleryDl={() => setIsGalleryDlOpen(true)}
        />

        {/* Floating Expand Sidebar Button when collapsed on desktop */}
        {isSidebarCollapsed && (
          <button
            type="button"
            onClick={() => setIsSidebarCollapsed(false)}
            className="hidden lg:flex absolute left-3 top-3 z-30 items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-900/90 px-2.5 py-1 text-xs text-zinc-300 shadow-xl backdrop-blur-md hover:border-zinc-500 hover:text-white transition-all hover:scale-105"
            title="Expand sidebar (Ctrl+B)"
          >
            <PanelLeftOpen className="h-3.5 w-3.5 text-sky-400" />
            <span className="font-medium text-[11px]">Sidebar</span>
          </button>
        )}

        {/* Gallery Viewport */}
        <main
          ref={mainScrollRef}
          className="flex-1 min-h-0 h-full overflow-y-auto overscroll-contain flex flex-col"
          onScroll={handleMainScroll}
          onContextMenu={(e) => {
            if ((e.target as HTMLElement).tagName !== 'IMG') {
              handleTargetContextMenu(e, { type: 'canvas' });
            }
          }}
        >
          {/* Permanent Top Control Bar: Search Capsule, Autocomplete, History, Guide & Layout Switches */}
          <div className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md px-4 py-2 text-xs shrink-0">
            {/* Left: Search & Sort Controls */}
            <div className="flex items-center gap-2">
              {/* Ultra-Modern Capsule Search Bar */}
              <div className="relative">
                <div
                  className={`relative flex items-center transition-all duration-300 ease-out rounded-full border backdrop-blur-md shadow-inner ${
                    isSearchFocused || searchQuery || isSearchDropdownOpen || isAutocompleteOpen
                      ? 'w-64 sm:w-80 md:w-96 bg-zinc-900/90 border-cyan-500/80 ring-2 ring-cyan-500/20 shadow-[0_0_15px_rgba(6,182,212,0.15)]'
                      : 'w-48 sm:w-56 bg-zinc-900/60 border-zinc-700/60 hover:border-zinc-600 hover:bg-zinc-900/80'
                  }`}
                >
                  <Search
                    className={`ml-3.5 h-3.5 w-3.5 shrink-0 transition-colors pointer-events-none ${
                      isSearchFocused || searchQuery || isSearchDropdownOpen || isAutocompleteOpen
                        ? 'text-cyan-400'
                        : 'text-zinc-400'
                    }`}
                  />
                  <input
                    ref={gallerySearchInputRef}
                    type="text"
                    value={searchQuery}
                    onFocus={() => {
                      setIsSearchFocused(true);
                      if (searchQuery.trim()) {
                        const suggestions = getSearchSuggestions(
                          searchQuery,
                          gallerySearchInputRef.current?.selectionStart ?? searchQuery.length,
                          activeVaultImages,
                          settings.customTagCategories
                        );
                        setAutocompleteSuggestions(suggestions);
                        setIsAutocompleteOpen(suggestions.length > 0);
                      } else {
                        setIsSearchDropdownOpen(true);
                      }
                    }}
                    onBlur={() => setIsSearchFocused(false)}
                    onChange={handleSearchChange}
                    onKeyDown={handleSearchKeyDown}
                    placeholder={
                      isSearchFocused
                        ? stackedQueries.length > 0
                          ? 'Add another search filter (Enter to stack)...'
                          : 'Search tags, regex, -viewed, path:, NAND, XOR...'
                        : stackedQueries.length > 0
                        ? `${stackedQueries.length} filter(s) active • Search gallery (Ctrl+S)...`
                        : 'Search gallery (Ctrl+S)...'
                    }
                    className="w-full bg-transparent py-1.5 pl-2.5 pr-2 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none"
                  />

                  {/* Right action area: result count badge, clear, help guide, history */}
                  <div className="mr-2 flex items-center gap-1.5 shrink-0">
                    {searchQuery ? (
                      <>
                        <span
                          className="rounded-full bg-cyan-950/80 px-2 py-0.5 text-[10px] font-mono font-medium text-cyan-300 border border-cyan-800/40"
                          title={`${filteredImages.length} matches`}
                        >
                          {filteredImages.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setIsAutocompleteOpen(false);
                            gallerySearchInputRef.current?.focus();
                          }}
                          className="rounded-full p-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-white transition-colors"
                          title="Clear search (Esc)"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : !isSearchFocused ? (
                      <div className="flex items-center gap-1 pointer-events-none">
                        <kbd className="rounded-md border border-zinc-700/70 bg-zinc-800/90 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-zinc-400 shadow-xs">
                          Ctrl S
                        </kbd>
                        <kbd className="hidden sm:inline-block rounded-md border border-zinc-800 bg-zinc-800/60 px-1 py-0.5 font-mono text-[9px] text-zinc-500">
                          /
                        </kbd>
                      </div>
                    ) : null}

                    {/* Syntax Help Guide Button */}
                    <button
                      type="button"
                      onClick={() => setIsSearchHelpOpen(true)}
                      className="p-1 rounded-full text-zinc-400 hover:text-cyan-300 hover:bg-cyan-950/40 transition-colors"
                      title="Search & Query Syntax Guide (Boolean, Regex, Namespaces)"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                    </button>

                    {/* Search History Toggle */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsAutocompleteOpen(false);
                        setIsSearchDropdownOpen((prev) => !prev);
                      }}
                      className={`p-1 rounded-full transition-colors ${
                        isSearchDropdownOpen ? 'text-cyan-400 bg-cyan-950/60' : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                      title="Recent searches, bookmarks & quick syntax"
                    >
                      <Clock className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Autocomplete Suggestions Dropdown */}
                <SearchAutocompleteDropdown
                  suggestions={autocompleteSuggestions}
                  selectedIndex={selectedSuggestionIndex}
                  isOpen={isAutocompleteOpen}
                  onSelect={handleApplySuggestion}
                  onClose={() => setIsAutocompleteOpen(false)}
                />

                {/* Search History & Bookmarks Dropdown */}
                <SearchHistoryDropdown
                  vaultId={activeVaultId}
                  vaultName={activeVault?.name}
                  currentQuery={searchQuery}
                  isOpen={isSearchDropdownOpen && !isAutocompleteOpen}
                  onClose={() => setIsSearchDropdownOpen(false)}
                  onSelectQuery={(q) => {
                    setSearchQuery(q);
                    setIsSearchDropdownOpen(false);
                    if (settings.recordSearchHistory !== false) {
                      addVaultSearchHistory(activeVaultId, q);
                    }
                  }}
                  onAppendToken={(token) => {
                    setSearchQuery((prev) => {
                      const trimmed = prev.trim();
                      if (!trimmed) return token;
                      if (trimmed.includes(token)) return prev;
                      return `${trimmed} ${token}`;
                    });
                  }}
                  recordHistory={settings.recordSearchHistory !== false}
                />
              </div>

              {/* Sort Selector */}
              <div className="relative flex items-center">
                <select
                  value={`${sortField}-${sortOrder}`}
                  onChange={(e) => {
                    const [f, o] = e.target.value.split('-');
                    handleSortChange(f as SortField, o as SortOrder);
                  }}
                  className="rounded-lg border border-zinc-800 bg-zinc-900/90 px-2.5 py-1 text-xs text-zinc-300 hover:border-zinc-700 cursor-pointer focus:border-sky-500 focus:outline-none transition-colors"
                  title="Sort gallery assets"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={`${opt.field}-${opt.order}`} value={`${opt.field}-${opt.order}`}>
                      Sort: {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Center: Mode Switcher, Limit Selector, Layout Mode & Thumbnail Size Switchers */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center rounded-lg border border-zinc-800 bg-zinc-900/80 p-0.5">
                <button
                  type="button"
                  onClick={() => handleSelectGalleryMode('infinite')}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    galleryMode === 'infinite'
                      ? 'bg-sky-500/20 text-sky-300 font-semibold shadow-xs'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                  title="Infinite Scrolling Feed"
                >
                  <span className="text-sm">∞</span>
                  <span>Infinite</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectGalleryMode('paginated')}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    galleryMode === 'paginated'
                      ? 'bg-sky-500/20 text-sky-300 font-semibold shadow-xs'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                  title="Paginated Pages"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>Pages</span>
                </button>
              </div>

              {/* Items Per Page Selector (Visible in Paginated mode) */}
              {galleryMode === 'paginated' && (
                <div className="flex items-center gap-1.5 text-zinc-400 animate-in fade-in duration-150">
                  <span className="text-[11px] hidden sm:inline">Per page:</span>
                  <select
                    value={itemsPerPage}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setItemsPerPage(val);
                      setSettings((prev) => ({ ...prev, itemsPerPage: val }));
                      setCurrentPage(1);
                      if (mainScrollRef.current) {
                        mainScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
                      }
                    }}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-200 focus:border-sky-500 focus:outline-none"
                  >
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                    <option value={250}>250</option>
                    <option value={500}>500</option>
                  </select>
                </div>
              )}

              {/* Layout mode switcher */}
              <div className="flex items-center rounded-lg border border-zinc-800 bg-zinc-900/80 p-0.5">
                <button
                  type="button"
                  onClick={() => setSettings((prev) => ({ ...prev, galleryLayout: 'grid' }))}
                  className={`p-1.5 rounded transition-colors ${
                    settings.galleryLayout === 'grid' || !settings.galleryLayout
                      ? 'bg-sky-500/20 text-sky-400 font-bold'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                  title="Standard Grid View"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSettings((prev) => ({ ...prev, galleryLayout: 'masonry' }))}
                  className={`p-1.5 rounded transition-colors ${
                    settings.galleryLayout === 'masonry'
                      ? 'bg-sky-500/20 text-sky-400 font-bold'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                  title="Masonry View (Natural Pinterest Ratio)"
                >
                  <Columns3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSettings((prev) => ({ ...prev, galleryLayout: 'list' }))}
                  className={`p-1.5 rounded transition-colors ${
                    settings.galleryLayout === 'list' || settings.galleryLayout === 'compact'
                      ? 'bg-sky-500/20 text-sky-400 font-bold'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                  title="Detailed List / Table View"
                >
                  <List className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Thumbnail size pills */}
              <div className="hidden sm:flex items-center gap-1 bg-zinc-900/80 border border-zinc-800 rounded-lg p-0.5">
                {(['sm', 'md', 'lg', 'xl'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setSettings((prev) => ({ ...prev, thumbnailSize: sz }))}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase transition-colors ${
                      settings.thumbnailSize === sz
                        ? 'bg-zinc-800 text-sky-400 font-bold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                    title={`Size: ${sz.toUpperCase()}`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            {/* Right: Showing count */}
            <div className="text-[11px] font-mono text-zinc-400">
              Showing <span className="font-semibold text-zinc-200">{displayedImages.length}</span> of{' '}
              <span className="font-semibold text-zinc-200">{filteredImages.length}</span> items
              {galleryMode === 'paginated' && totalPages > 1 && (
                <span className="ml-2 text-zinc-500">(Page {currentPage} of {totalPages})</span>
              )}
            </div>
          </div>

          {/* Active Filter Chips Bar (Directly Below Search Bar, No Redundant Local/Vault Pill) */}
          <ActiveFilterChipsBar
            query={searchQuery}
            stackedQueries={stackedQueries}
            activeFolder={activeFolder}
            activeCategory={activeCategory}
            activeFormat={activeFormat}
            showFavoritesOnly={showFavoritesOnly}
            showHistoryOnly={showHistoryOnly}
            selectedTagNames={selectedTagNames}
            totalMatches={filteredImages.length}
            onRemoveQueryToken={(rawToken) => {
              setSearchQuery((prev) => removeTokenFromQuery(prev, rawToken));
            }}
            onRemoveStackedQuery={(q) => {
              setStackedQueries((prev) => prev.filter((item) => item !== q));
              if (q.toLowerCase().startsWith('folder:')) setActiveFolder(null);
              if (q.toLowerCase().startsWith('category:') || q.toLowerCase().startsWith('mediatype:')) setActiveCategory(null);
              if (q.toLowerCase() === 'fav:true') setShowFavoritesOnly(false);
              if (q.toLowerCase() === 'viewed:true') setShowHistoryOnly(false);
              if (q.toLowerCase().startsWith('format:')) setActiveFormat(null);
            }}
            onRemoveFolder={() => setActiveFolder(null)}
            onRemoveCategory={() => setActiveCategory(null)}
            onRemoveFormat={() => setActiveFormat(null)}
            onRemoveFavoritesOnly={() => setShowFavoritesOnly(false)}
            onRemoveHistoryOnly={() => setShowHistoryOnly(false)}
            onRemoveTag={(tagName) => {
              setSelectedTagNames((prev) => prev.filter((t) => t.toLowerCase() !== tagName.toLowerCase()));
            }}
            onClearAllFilters={() => {
              setActiveFolder(null);
              setActiveCategory(null);
              setActiveFormat(null);
              setShowFavoritesOnly(false);
              setShowHistoryOnly(false);
              setSelectedTagNames([]);
              setSearchQuery('');
              setStackedQueries([]);
            }}
          />

          {/* Main Content Area: Zero-State OR Grid */}
          <div className="flex-1 min-h-0 flex flex-col">
            {filteredImages.length === 0 ? (
              <div className="flex flex-1 min-h-[50vh] flex-col items-center justify-center p-6 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-zinc-900 border border-zinc-800 mb-4">
                  {images.length === 0 ? (
                    <HardDrive className="h-8 w-8 text-amber-400" />
                  ) : (
                    <Filter className="h-8 w-8 text-zinc-500" />
                  )}
                </div>
                <h3 className="text-base font-semibold text-white">
                  {images.length === 0 ? 'Your Vault Library is Empty' : 'No Images Match Your Criteria'}
                </h3>
                <p className="max-w-sm text-xs text-zinc-400 mt-1">
                  {images.length === 0
                    ? 'Scan your local vault folders or import images to get started.'
                    : 'Try clearing active filters or adjusting your search query above.'}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {images.length === 0 ? (
                    <>
                      {vaults.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleRescanVault(activeVaultId || vaults[0].id)}
                          className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-400 transition-colors shadow-lg shadow-amber-500/20"
                        >
                          Rescan Vault ({activeVault && !isVaultUnlocked(activeVault, vaultUnlockState) ? 'Locked' : (vaults.find((v) => v.id === activeVaultId)?.name || vaults[0]?.name)})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => folderInputRef.current?.click()}
                        className="rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-700 transition-colors"
                      >
                        Import Folder
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-700 transition-colors"
                      >
                        Add Images
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveFolder(null);
                        setActiveCategory(null);
                        setActiveFormat(null);
                        setShowFavoritesOnly(false);
                        setShowHistoryOnly(false);
                        setSelectedTagNames([]);
                        setSearchQuery('');
                      }}
                      className="rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-700 transition-colors"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col flex-1 min-h-0">
                {/* Gallery Grid */}
                <GalleryGrid
                  images={displayedImages}
                  selectedIds={selectedIds}
                  settings={settings}
                  customTagCategories={settings.customTagCategories}
                  highlightedImageId={highlightedImageId}
                  onSelectImage={handleSelectImage}
                  onOpenViewer={handleOpenViewer}
                  onToggleFavorite={handleToggleFavorite}
                  onContextMenu={handleContextMenu}
                />

                {/* Bottom Pagination Bar */}
                {galleryMode === 'paginated' && totalPages > 1 && (
                  <PaginationBar
                    currentPage={currentPage}
                    totalPages={totalPages}
                    totalItems={filteredImages.length}
                    itemsPerPage={itemsPerPage}
                    onPageChange={handlePageChange}
                    onScrollToTop={scrollToTop}
                    position="bottom"
                  />
                )}

                {/* Infinite Scroll Footer */}
                {galleryMode === 'infinite' && (
                  <div className="mt-auto py-6 text-center">
                    {infiniteLoadedCount < filteredImages.length ? (
                      <div className="flex flex-col items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setInfiniteLoadedCount((prev) => Math.min(filteredImages.length, prev + itemsPerPage))
                          }
                          className="rounded-xl border border-zinc-700 bg-zinc-800 px-5 py-2 text-xs font-semibold text-zinc-200 shadow-md hover:bg-zinc-700 hover:text-white transition-all hover:scale-105"
                        >
                          Load More (+{Math.min(itemsPerPage, filteredImages.length - infiniteLoadedCount)})
                        </button>
                        <span className="text-[11px] font-mono text-zinc-500">
                          {filteredImages.length - infiniteLoadedCount} remaining
                        </span>
                      </div>
                    ) : filteredImages.length > 0 ? (
                      <div className="text-xs font-mono text-zinc-600">
                        — All {filteredImages.length} items loaded —
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Floating Quick Scroll to Top / Bottom Widget */}
      {filteredImages.length > 0 && (
        <div
          className="fixed bottom-6 right-6 z-30 flex flex-col items-center gap-1 rounded-2xl border border-zinc-800/80 bg-zinc-900/90 p-1 shadow-2xl backdrop-blur-md animate-in fade-in duration-200"
          role="navigation"
          aria-label="Scroll controls"
        >
          <button
            type="button"
            onClick={scrollToTop}
            className="flex h-7 w-7 items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-800 hover:text-sky-400 transition-all hover:scale-105 active:scale-95"
            title="Scroll to top of page (Home)"
          >
            <ArrowUpToLine className="h-3.5 w-3.5" />
          </button>
          <div className="h-px w-4 bg-zinc-800" />
          <button
            type="button"
            onClick={scrollToBottom}
            className="flex h-7 w-7 items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-800 hover:text-sky-400 transition-all hover:scale-105 active:scale-95"
            title="Scroll to page end / navigation (End)"
          >
            <ArrowDownToLine className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Fullscreen Interactive Image Viewer */}
      {viewerIndex !== null && filteredImages[viewerIndex] && (
        <ImageViewer
          images={filteredImages}
          currentIndex={viewerIndex}
          settings={settings}
          customTagCategories={settings.customTagCategories}
          onClose={() => {
            if (viewerIndex !== null && filteredImages[viewerIndex]) {
              const activeItem = filteredImages[viewerIndex];
              updateResumeSession(activeItem);
              setHighlightedImageId(activeItem.id);
              setTimeout(() => setHighlightedImageId(null), 3500);
            }
            setViewerIndex(null);
          }}
          onNavigate={(newIdx) => {
            setViewerIndex(newIdx);
            if (filteredImages[newIdx]) {
              recordImageView(filteredImages[newIdx].id);
              updateResumeSession(filteredImages[newIdx]);
              if (galleryMode === 'paginated') {
                setCurrentPage(Math.floor(newIdx / itemsPerPage) + 1);
              }
            }
          }}
          onToggleFavorite={handleToggleFavorite}
          onOpenTagModal={(item) => setTaggingItem(item)}
          onDeleteImage={(id) => {
            if (!settings.confirmBeforeDelete || window.confirm('Delete this image?')) {
              handleDeleteImages([id]);
            }
          }}
          onUpdateTransforms={handleUpdateTransforms}
          onUpdateSetting={handleUpdateSetting}
        />
      )}

      {/* Dynamic Global Context Menu (feature-driven, single & bulk unified) */}
      <ContextMenu
        state={contextMenu}
        onClose={() => setContextMenu({ ...contextMenu, visible: false })}
        onOpenViewer={handleOpenViewer}
        onToggleFavorite={(ids) => ids.forEach((id) => handleToggleFavorite(id))}
        onOpenTagModal={(item) => setTaggingItem(item)}
        onOpenBulkTag={() => setIsBulkTagOpen(true)}
        onRotate={(ids) => {
          ids.forEach((id) => {
            const item = images.find((i) => i.id === id);
            if (item) {
              handleUpdateTransforms(id, { rotation: ((item.rotation || 0) + 90) % 360 });
            }
          });
        }}
        onFlipH={(ids) => {
          ids.forEach((id) => {
            const item = images.find((i) => i.id === id);
            if (item) {
              handleUpdateTransforms(id, { flipH: !item.flipH });
            }
          });
        }}
        onDownload={(items) => {
          items.forEach((item) => {
            if (!item.src) return;
            const a = document.createElement('a');
            a.href = item.src;
            a.download = item.name;
            a.click();
          });
        }}
        onDelete={(ids) => {
          if (
            !settings.confirmBeforeDelete ||
            window.confirm(`Delete ${ids.length} image(s)?`)
          ) {
            handleDeleteImages(ids);
          }
        }}
        onFindDuplicatesOf={() => {
          setIsDuplicatesOpen(true);
        }}
        onOpenInfo={(item) => {
          handleOpenViewer(item);
        }}
        onRescanVault={handleRescanVault}
        onRenameItem={(item) => setFileManagerModal({ type: 'renameFile', item })}
        onMoveItem={(items) => setFileManagerModal({ type: 'moveFiles', items, availableFolders: folders })}
        onCopyFileName={(item) => {
          navigator.clipboard.writeText(item.name);
          showToast(`Copied filename: "${item.name}"`);
        }}
        onCopyFilePath={(item) => {
          const p = (item as any).fullPath || (item.vaultRootPath && item.relativePath ? `${item.vaultRootPath}/${item.relativePath}` : item.src);
          navigator.clipboard.writeText(p);
          showToast('Copied file path to clipboard');
        }}
        onRevealItem={(item) => {
          const p = (item as any).fullPath || (item.vaultRootPath && item.relativePath ? `${item.vaultRootPath}/${item.relativePath}` : null);
          if (p) handleReveal(p);
          else showToast('Asset is stored in browser cache');
        }}
        onCreateSubfolder={(parentFolder) => {
          setFileManagerModal({ type: 'createFolder', parentPath: parentFolder || activeFolder || '' });
        }}
        onRenameFolder={(folderPath) => {
          setFileManagerModal({ type: 'renameFolder', folderPath });
        }}
        onMoveFolder={(folderPath) => {
          setFileManagerModal({ type: 'moveFolder', folderPath, availableFolders: folders.filter((f) => f !== folderPath) });
        }}
        onDeleteFolder={(folderPath) => {
          handleDeleteFolderOnDisk(folderPath);
        }}
        onRevealFolder={(folderPath) => {
          const activeVault = vaults.find((v) => v.id === activeVaultId);
          const p = activeVault?.paths?.[0] ? `${activeVault.paths[0]}/${folderPath}` : null;
          if (p) handleReveal(p);
          else showToast('Folder is virtual in browser session');
        }}
        onImportFiles={(targetFolder) => {
          targetUploadFolderRef.current = targetFolder || activeFolder || null;
          fileInputRef.current?.click();
        }}
        onImportFolder={(targetFolder) => {
          targetUploadFolderRef.current = targetFolder || activeFolder || null;
          folderInputRef.current?.click();
        }}
        onOpenGalleryDl={() => setIsGalleryDlOpen(true)}
        onSelectFolder={setActiveFolder}
        onSelectActiveVault={handleSelectActiveVault}
        onOpenVaultManager={() => setIsVaultModalOpen(true)}
        onOpenDuplicates={(scopeFolder) => {
          if (scopeFolder) setActiveFolder(scopeFolder);
          setIsDuplicatesOpen(true);
        }}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onSelectAll={handleSelectAll}
        onClearSelection={handleClearSelection}
        onInvertSelection={handleInvertSelection}
        onToggleRecursiveSubfolders={() => setIsRecursiveSubfolders(!isRecursiveSubfolders)}
        onToggleFolderViewMode={() => setFolderViewMode((prev) => (prev === 'tree' ? 'list' : 'tree'))}
        activeVault={activeVault}
        vaultUnlockState={vaultUnlockState}
      />

      {/* Single Image Booru Tag Modal */}
      {taggingItem && (
        <TagModal
          image={taggingItem}
          allExistingTags={allExistingTags}
          customCategories={settings.customTagCategories}
          onSave={handleSaveTags}
          onClose={() => setTaggingItem(null)}
        />
      )}

      {/* Bulk Tag Editor Modal */}
      {isBulkTagOpen && (
        <BulkTagModal
          selectedImages={selectedImagesList}
          customCategories={settings.customTagCategories}
          onApplyBulkTags={handleApplyBulkTags}
          onClose={() => setIsBulkTagOpen(false)}
        />
      )}

      {/* Duplicate Detector Modal */}
      {isDuplicatesOpen && (
        <DuplicateDetectorModal
          images={activeVaultImages}
          onDeleteImages={handleDeleteImages}
          onClose={() => setIsDuplicatesOpen(false)}
        />
      )}

      {/* Gallery-dl Online Viewer & Downloader Modal */}
      {isGalleryDlOpen && (
        <GalleryDlModal
          onImportImages={(newImgs) => {
            setImages((prev) => deduplicateImages([...newImgs, ...prev]));
          }}
          onClose={() => setIsGalleryDlOpen(false)}
        />
      )}

      {/* Vault System & Storage Locations Modal */}
      {isVaultModalOpen && (
        <VaultManagerModal
          vaults={vaults}
          activeVaultId={activeVaultId}
          images={images}
          vaultUnlockState={vaultUnlockState}
          onSelectActiveVault={handleSelectActiveVault}
          onUnlockVault={handleUnlockVault}
          onLockVault={handleLockVault}
          onSaveVaults={(newVaults) => setVaults(deduplicateVaults(newVaults, images).canonicalVaults)}
          onAddImages={(newImgs) => {
            setImages((prev) => {
              if (newImgs.length === 0) return prev;
              const vaultId = newImgs[0].vaultId;
              const others = vaultId ? prev.filter((i) => i.vaultId !== vaultId) : prev;
              return deduplicateImages([...newImgs, ...others]);
            });
          }}
          onRescanVault={handleRescanVault}
          onClose={() => setIsVaultModalOpen(false)}
        />
      )}

      {/* Settings Modal */}
      {isSettingsOpen && (
        <SettingsModal
          settings={settings}
          imageCount={activeVaultImages.length}
          totalStorageBytes={activeVaultImages.reduce((sum, img) => sum + img.size, 0)}
          activeVaultId={activeVaultId}
          activeVaultName={activeVault?.name}
          onSaveSettings={(newSettings) => setSettings(newSettings)}
          onResetToDefaults={() => {
            setSettings(DEFAULT_SETTINGS);
          }}
          onClearAllData={() => {
            if (window.confirm('Clear all stored images and tags from offline storage?')) {
              setImages([]);
              setSelectedIds(new Set());
              setViewerIndex(null);
            }
          }}
          onClose={() => setIsSettingsOpen(false)}
        />
      )}

      {/* Booru Tag & Category Manager Modal */}
      {isTagManagerOpen && (
        <TagCategoryManagerModal
          isOpen={isTagManagerOpen}
          vaultId={activeVaultId}
          vaultName={activeVault?.name}
          images={activeVaultImages}
          selectedImageIds={Array.from(selectedIds)}
          customCategories={settings.customTagCategories}
          onCreateCategory={handleCreateTagCategory}
          onUpdateCategory={handleUpdateCategory}
          onRemoveCategory={handleRemoveTagCategory}
          onClearCategoryTags={handleClearCategoryTags}
          onAddTagToCategory={handleAddTagToCategory}
          onRenameTagGlobally={handleRenameTagGlobally}
          onMoveTagCategory={handleMoveTagCategory}
          onDeleteTagGlobally={handleDeleteTagGlobally}
          onClose={() => setIsTagManagerOpen(false)}
        />
      )}

      {/* Search & Query Syntax Guide Modal */}
      {isSearchHelpOpen && (
        <SearchHelpModal
          isOpen={isSearchHelpOpen}
          onClose={() => setIsSearchHelpOpen(false)}
          onApplyQuery={(q) => {
            setSearchQuery(q);
            if (settings.recordSearchHistory !== false) {
              addVaultSearchHistory(activeVaultId, q);
            }
          }}
        />
      )}

      {/* File Manager Action Modal (Rename, Move, Create Folder) */}
      {fileManagerModal && (
        <FileManagerModal
          mode={fileManagerModal}
          onClose={() => setFileManagerModal(null)}
          onRenameFile={handleRenameFileOnDisk}
          onRenameFolder={handleRenameFolderOnDisk}
          onCreateFolder={handleCreateFolderOnDisk}
          onMoveFiles={handleMoveFilesOnDisk}
          onMoveFolder={handleMoveFolderOnDisk}
        />
      )}

      {/* Global Hidden Import Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.jpg,.jpeg,.png,.gif,.webp,.svg,.bmp,.avif,.ico,.tiff,.mp4,.webm"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            processFiles(e.target.files, targetUploadFolderRef.current || activeFolder || undefined);
            targetUploadFolderRef.current = null;
          }
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        // @ts-ignore
        webkitdirectory=""
        directory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            processFiles(e.target.files, targetUploadFolderRef.current || activeFolder || undefined);
            targetUploadFolderRef.current = null;
          }
        }}
      />

      {/* Action Toast Feedback */}
      {toastNotice && (
        <div className="fixed bottom-6 left-6 z-[80] flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white shadow-2xl animate-in fade-in slide-in-from-bottom-2 duration-150">
          <Check className="h-4 w-4" />
          <span>{toastNotice}</span>
        </div>
      )}
    </div>
  );
}
