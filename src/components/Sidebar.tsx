import React, { useState } from 'react';
import { 
  Folder, 
  FolderPlus, 
  Tag as TagIcon, 
  Layers, 
  Heart, 
  Plus, 
  Trash2, 
  SlidersHorizontal,
  ChevronDown,
  ChevronRight,
  Sparkles,
  HardDrive,
  FolderOpen,
  Play,
  Film,
  RefreshCw,
  PanelLeftClose,
  History,
  FolderRoot,
  Globe,
  Lock,
  Unlock,
  FileCode,
  Image as ImageIcon
} from 'lucide-react';
import { CustomTagCategory, ImageItem, ImageTag, TagCategoryType, Vault } from '../types';
import { TagPill } from './TagPill';
import { buildFolderTree, FolderTreeNode, isVaultLocked, isVaultUnlocked } from '../utils/vault';

interface SidebarProps {
  images: ImageItem[];
  folders: string[];
  categories: string[];
  vaults: Vault[];
  activeVaultId: string | null;
  activeFolder: string | null;
  activeCategory: string | null;
  selectedTagNames: string[];
  customTagCategories: CustomTagCategory[];
  showFavoritesOnly: boolean;
  showHistoryOnly?: boolean;
  activeFormat: string | null;
  isRecursiveSubfolders: boolean;
  folderViewMode?: 'tree' | 'list';
  onToggleFolderViewMode?: () => void;
  onContextMenuTarget?: (e: React.MouseEvent, target: { type: 'folder' | 'vault' | 'canvas'; folder?: string; vault?: Vault }) => void;
  onSelectFolder: (folder: string | null) => void;
  onSelectCategory: (category: string | null) => void;
  onToggleTagFilter: (tagName: string) => void;
  onToggleFavoritesOnly: () => void;
  onToggleHistoryOnly?: () => void;
  onSelectFormat: (format: string | null) => void;
  onAddFolder: (folderName: string) => void;
  onAddCustomCategory: (categoryName: string) => void;
  onSelectActiveVault: (vaultId: string | null) => void;
  onOpenVaultManager: () => void;
  onRescanVault: (vaultId: string) => void;
  onToggleRecursiveSubfolders: () => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  isOnlineMode?: boolean;
  onToggleOnlineMode?: (online: boolean) => void;
  onOpenGalleryDl?: () => void;
  vaultUnlockState?: Record<string, boolean>;
  onLockVault?: (vaultId: string) => void;
  onOpenTagManager?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  images,
  folders,
  categories,
  vaults,
  activeVaultId,
  activeFolder,
  activeCategory,
  selectedTagNames,
  customTagCategories,
  showFavoritesOnly,
  showHistoryOnly = false,
  activeFormat,
  isRecursiveSubfolders,
  folderViewMode: propViewMode,
  onToggleFolderViewMode,
  onContextMenuTarget,
  onSelectFolder,
  onSelectCategory,
  onToggleTagFilter,
  onToggleFavoritesOnly,
  onToggleHistoryOnly,
  onSelectFormat,
  onAddFolder,
  onAddCustomCategory,
  onSelectActiveVault,
  onOpenVaultManager,
  onRescanVault,
  onToggleRecursiveSubfolders,
  isOpenMobile,
  onCloseMobile,
  isCollapsed = false,
  onToggleCollapse,
  isOnlineMode = false,
  onToggleOnlineMode,
  onOpenGalleryDl,
  vaultUnlockState,
  onLockVault,
  onOpenTagManager,
}) => {
  const [newFolderName, setNewFolderName] = useState('');
  const [isAddingFolder, setIsAddingFolder] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [isAddingCat, setIsAddingCat] = useState(false);
  const [tagFilterSearch, setTagFilterSearch] = useState('');
  const [selectedTagCategory, setSelectedTagCategory] = useState<string>('all');
  const [showAllTags, setShowAllTags] = useState(false);
  const [localViewMode, setLocalViewMode] = useState<'tree' | 'list'>('tree');
  const folderViewMode = propViewMode !== undefined ? propViewMode : localViewMode;
  const setFolderViewMode = (mode: 'tree' | 'list') => {
    if (onToggleFolderViewMode && mode !== folderViewMode) {
      onToggleFolderViewMode();
    }
    setLocalViewMode(mode);
  };
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [isSyncing, setIsSyncing] = useState(false);
  const [isRootCollapsed, setIsRootCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('visionflow_root_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleRootCollapse = () => {
    setIsRootCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('visionflow_root_collapsed', String(next));
      } catch {}
      if (next) {
        setExpandedFolders(new Set());
      }
      return next;
    });
  };

  const activeVault = vaults.find((v) => v.id === activeVaultId) || null;
  const isVaultActiveUnlocked = activeVault ? isVaultUnlocked(activeVault, vaultUnlockState) : true;

  // Vault-scoped recursive folder tree (built from vault subfolders + image folders)
  const vaultFolderTree: FolderTreeNode[] = React.useMemo(() => {
    let tree: FolderTreeNode[] = [];
    if (!activeVault) {
      const unlockedVaults = vaults.filter((v) => isVaultUnlocked(v, vaultUnlockState));
      const allSubfolders: string[] = Array.from(new Set(unlockedVaults.flatMap((v) => v.subfolders || [])));
      tree = buildFolderTree(allSubfolders, images);
    } else {
      if (!isVaultUnlocked(activeVault, vaultUnlockState)) {
        return [];
      }
      tree = buildFolderTree(activeVault.subfolders || [], images, activeVault.id);
    }
    return tree.filter((n) => n.name.toLowerCase() !== 'root' && n.path.toLowerCase() !== 'root');
  }, [activeVault, vaults, images, vaultUnlockState]);

  // Flat folders list excluding canonical 'Root'
  const displayFolders = React.useMemo(() => {
    return folders.filter((f) => f.toLowerCase() !== 'root');
  }, [folders]);

  // Compute folder counts
  const folderCounts: Record<string, number> = {};
  folders.forEach((f) => {
    folderCounts[f] = images.filter((img) => img.folder === f).length;
  });

  // Compute category counts
  const categoryCounts: Record<string, number> = {};
  categories.forEach((c) => {
    if (c === 'All') categoryCounts[c] = images.length;
    else if (c === 'Favorites') categoryCounts[c] = images.filter((img) => img.isFavorite).length;
    else categoryCounts[c] = images.filter((img) => img.category.toLowerCase() === c.toLowerCase()).length;
  });

  // Compute animated pictures count
  const animatedCount = images.filter(
    (img) =>
      img.isAnimated ||
      img.format === 'gif' ||
      img.format === 'apng' ||
      img.format === 'mp4' ||
      img.format === 'webm' ||
      (img.format === 'webp' && (img.animationType === 'webp' || img.name.toLowerCase().includes('anim'))) ||
      (img.format === 'svg' && img.animationType === 'svg') ||
      (img.tags && img.tags.some((t) => t.name.toLowerCase() === 'animated'))
  ).length;

  // Extract unique tags with counts and category
  const tagStats = React.useMemo(() => {
    const map = new Map<string, { tag: ImageTag; count: number }>();
    images.forEach((img) => {
      img.tags.forEach((t) => {
        const key = t.name.toLowerCase();
        if (map.has(key)) {
          map.get(key)!.count += 1;
        } else {
          map.set(key, { tag: t, count: 1 });
        }
      });
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [images]);

  const filteredTags = tagStats.filter((item) => {
    const matchesSearch = item.tag.name.toLowerCase().includes(tagFilterSearch.toLowerCase());
    const matchesCat =
      selectedTagCategory === 'all' ||
      (item.tag.category || 'general').toLowerCase() === selectedTagCategory.toLowerCase();
    return matchesSearch && matchesCat;
  });

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    onAddFolder(newFolderName.trim());
    setNewFolderName('');
    setIsAddingFolder(false);
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    onAddCustomCategory(newCatName.trim());
    setNewCatName('');
    setIsAddingCat(false);
  };

  const toggleFolderExpand = (path: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const renderVaultTree = (nodes: FolderTreeNode[], depth = 0): React.ReactNode => {
    return nodes.map((node) => {
      const isActive = activeFolder === node.path;
      const isExpanded = expandedFolders.has(node.path);
      const hasChildren = node.children.length > 0;
      return (
        <div key={node.path}>
          <div
            onClick={() => onSelectFolder(isActive ? null : node.path)}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (onContextMenuTarget) {
                onContextMenuTarget(e, { type: 'folder', folder: node.path });
              }
            }}
            style={{ paddingLeft: `${depth * 12 + 4}px` }}
            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
              isActive
                ? 'bg-sky-950/50 text-sky-300 border border-sky-800/50'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
            }`}
          >
            <div className="flex items-center gap-1.5 truncate">
              {hasChildren ? (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleFolderExpand(node.path);
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && toggleFolderExpand(node.path)}
                  className="shrink-0 text-zinc-500 hover:text-white"
                >
                  {isExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                </span>
              ) : (
                <span className="w-3 shrink-0" />
              )}
              <Folder className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-sky-400' : 'text-zinc-500'}`} />
              <span className="truncate">{node.name}</span>
            </div>
            <span className="ml-1 shrink-0 text-[11px] text-zinc-500">{node.imageCount}</span>
          </div>
          {hasChildren && isExpanded && renderVaultTree(node.children, depth + 1)}
        </div>
      );
    });
  };

  const formats: { id: string; label: string; isAnim?: boolean }[] = [
    { id: 'gif', label: 'GIF', isAnim: true },
    { id: 'apng', label: 'APNG', isAnim: true },
    { id: 'webp', label: 'WEBP', isAnim: true },
    { id: 'svg', label: 'SVG', isAnim: true },
    { id: 'mp4', label: 'MP4', isAnim: true },
    { id: 'webm', label: 'WEBM', isAnim: true },
    { id: 'png', label: 'PNG' },
    { id: 'jpg', label: 'JPG' },
    { id: 'avif', label: 'AVIF' },
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpenMobile && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs lg:hidden"
        />
      )}

      <aside
        id="sidebar"
        className={`fixed top-12 bottom-0 left-0 z-40 border-r border-zinc-800 bg-zinc-950/95 flex flex-col backdrop-blur-md transition-all duration-200 ease-in-out lg:static ${
          isOpenMobile ? 'translate-x-0 w-64' : '-translate-x-full lg:translate-x-0'
        } ${
          isCollapsed ? 'lg:w-0 lg:border-r-0 lg:opacity-0 lg:pointer-events-none' : 'lg:w-64 lg:opacity-100'
        } h-full max-h-full shrink-0 overflow-hidden`}
      >
        <div className="w-64 min-w-[16rem] h-full flex-1 overflow-y-auto overscroll-contain px-3 py-4 space-y-6">
          {/* Library Mode: Local vs Online (gallery-dl) */}
          <div className="flex items-center rounded-xl border border-zinc-800 bg-zinc-900/60 p-1">
            <button
              type="button"
              onClick={() => onToggleOnlineMode?.(false)}
              className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-all ${
                !isOnlineMode
                  ? 'bg-zinc-800 text-white shadow-xs'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Local Mode: Browse offline library images, vaults, folders & tags"
            >
              <HardDrive className="h-3.5 w-3.5 text-sky-400" />
              <span>Local Mode</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleOnlineMode?.(true);
                onOpenGalleryDl?.();
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-all ${
                isOnlineMode
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-xs'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Online Mode (Work In Progress): Direct stream extraction via gallery-dl is experimental. Local Mode is the primary engine."
            >
              <Globe className="h-3.5 w-3.5 text-amber-400" />
              <span>Online</span>
              <span className="text-[9px] font-bold uppercase tracking-wider px-1 py-0.2 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
                WIP
              </span>
            </button>
          </div>

          {/* Quick Filters */}
          <div>
            <div className="flex items-center justify-between px-2 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
              <span>Quick Filters</span>
            </div>
            <div className="mt-2 space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  onSelectCategory(null);
                  onSelectFolder(null);
                  onSelectFormat(null);
                  if (showFavoritesOnly) onToggleFavoritesOnly();
                  if (showHistoryOnly && onToggleHistoryOnly) onToggleHistoryOnly();
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  !activeCategory && !activeFolder && !showFavoritesOnly && !activeFormat && !showHistoryOnly
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <HardDrive className="h-4 w-4 text-sky-400" />
                  <span>All Local Images</span>
                </div>
                <span className="text-[11px] text-zinc-500">{images.length}</span>
              </button>

              <button
                type="button"
                onClick={onToggleFavoritesOnly}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  showFavoritesOnly
                    ? 'bg-rose-950/40 text-rose-300 border border-rose-800/40'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Heart className={`h-4 w-4 ${showFavoritesOnly ? 'fill-rose-500 text-rose-500' : 'text-rose-400'}`} />
                  <span>Favorites</span>
                </div>
                <span className="text-[11px] text-zinc-500">
                  {images.filter((i) => i.isFavorite).length}
                </span>
              </button>

              {/* Recently Viewed History Quick Filter */}
              {onToggleHistoryOnly && (
                <button
                  type="button"
                  onClick={onToggleHistoryOnly}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    showHistoryOnly
                      ? 'bg-amber-950/40 text-amber-300 border border-amber-800/40'
                      : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <History className={`h-4 w-4 ${showHistoryOnly ? 'text-amber-400' : 'text-amber-500/80'}`} />
                    <span>Recently Viewed</span>
                  </div>
                  <span className="text-[11px] text-zinc-500">
                    {images.filter((i) => (i.viewCount && i.viewCount > 0) || (i.lastViewedAt && i.lastViewedAt > 0)).length}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Vault Storage Section */}
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-2.5">
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300 uppercase tracking-wider">
                <HardDrive className="h-3.5 w-3.5 text-amber-400" />
                <span>Vaults ({vaults.length})</span>
              </div>
              <button
                type="button"
                onClick={onOpenVaultManager}
                className="text-[10px] font-semibold text-amber-400 hover:text-amber-200 transition-colors"
                title="Manage storage paths & recursive subfolders"
              >
                Explorer
              </button>
            </div>

            {/* Active Vault Card / Selector */}
            <div className="space-y-1">
              <button
                type="button"
                onClick={onOpenVaultManager}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (onContextMenuTarget && activeVault) {
                    onContextMenuTarget(e, { type: 'vault', vault: activeVault });
                  }
                }}
                className="w-full text-left rounded-lg bg-zinc-900/90 border border-zinc-800 p-2 hover:border-amber-500/50 transition-colors"
              >
                <div className="flex items-center justify-between text-[11px]">
                  {activeVault && !isVaultActiveUnlocked ? (
                    <span className="font-semibold text-zinc-400 truncate flex items-center gap-1.5">
                      <Lock className="h-3 w-3 text-rose-400 shrink-0" />
                      <span className="filter blur-[6px] select-none font-mono">••••••••</span>
                    </span>
                  ) : (
                    <span className="font-semibold text-zinc-200 truncate">
                      {activeVaultId
                        ? vaults.find((v) => v.id === activeVaultId)?.name || 'Active Vault'
                        : 'No Vault Active'}
                    </span>
                  )}

                  {activeVault && isVaultLocked(activeVault) ? (
                    !isVaultActiveUnlocked ? (
                      <span className="text-[10px] font-mono text-rose-400 bg-rose-950/60 px-1.5 py-0.5 rounded border border-rose-500/20 flex items-center gap-1">
                        <Lock className="h-2.5 w-2.5" /> Locked
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-500/20 flex items-center gap-1">
                        <Unlock className="h-2.5 w-2.5" /> Unlocked
                      </span>
                    )
                  ) : (
                    <span className="text-[10px] font-mono text-amber-400/90 bg-amber-950/60 px-1 py-0.5 rounded border border-amber-500/20">
                      {activeVaultId
                        ? vaults.find((v) => v.id === activeVaultId)?.subfolders.length || 0
                        : vaults.reduce((acc, v) => acc + (isVaultUnlocked(v, vaultUnlockState) ? v.subfolders.length : 0), 0)}{' '}
                      subdirs
                    </span>
                  )}
                </div>
                <p className="text-[10px] font-mono text-zinc-500 truncate mt-0.5">
                  {activeVault && !isVaultActiveUnlocked ? (
                    <span className="filter blur-[6px] select-none font-mono">••••••••••••••••••••••••</span>
                  ) : activeVaultId ? (
                    vaults.find((v) => v.id === activeVaultId)?.folderPaths[0] || ''
                  ) : (
                    'Select a vault in Vault Manager'
                  )}
                </p>
              </button>
              {/* Rescan / sync / lock actions for the active vault */}
              {activeVault && (
                !isVaultActiveUnlocked ? (
                  <button
                    type="button"
                    onClick={onOpenVaultManager}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[10px] font-semibold text-rose-300 hover:bg-rose-500/20 transition-colors"
                    title="Vault is locked. Click to enter PIN and unlock."
                  >
                    <Lock className="h-3 w-3" />
                    Enter PIN to Unlock
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsSyncing(true);
                        onRescanVault(activeVault.id);
                        setTimeout(() => setIsSyncing(false), 1200);
                      }}
                      disabled={isSyncing}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[10px] font-semibold text-amber-300 hover:bg-amber-500/20 transition-colors disabled:opacity-50"
                      title="Rescan vault folders to sync the latest changes"
                    >
                      <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`} />
                      {isSyncing ? 'Syncing…' : 'Rescan / Sync Vault'}
                    </button>
                    {isVaultLocked(activeVault) && onLockVault && (
                      <button
                        type="button"
                        onClick={() => onLockVault(activeVault.id)}
                        className="flex items-center justify-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2 py-1 text-[10px] font-semibold text-rose-300 hover:bg-rose-500/20 transition-colors"
                        title="Lock this vault immediately"
                      >
                        <Lock className="h-3 w-3 text-rose-400" />
                        Lock
                      </button>
                    )}
                  </div>
                )
              )}
            </div>
          </div>

          {/* Folder Browsing (tree or list) */}
          <div>
            <div className="flex items-center justify-between px-2 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
              <div className="flex items-center gap-1.5">
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Folders ({folderViewMode === 'tree' ? vaultFolderTree.length : displayFolders.length})</span>
              </div>
              <div className="flex items-center gap-1">
                {/* Tree / List toggle */}
                <div className="flex items-center rounded border border-zinc-800 bg-zinc-900 p-0.5">
                  <button
                    type="button"
                    onClick={() => setFolderViewMode('tree')}
                    className={`rounded px-1 py-0.5 text-[9px] font-semibold ${folderViewMode === 'tree' ? 'bg-zinc-800 text-white' : 'text-zinc-500 hover:text-zinc-300'}`}
                    title="Tree view (nested folders)"
                  >
                    Tree
                  </button>
                  <button
                    type="button"
                    onClick={() => setFolderViewMode('list')}
                    className={`rounded px-1 py-0.5 text-[9px] font-semibold ${folderViewMode === 'list' ? 'bg-zinc-800 text-white' : 'text-zinc-500 hover:text-zinc-300'}`}
                    title="List view (flat)"
                  >
                    List
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddingFolder(!isAddingFolder)}
                  className="text-zinc-400 hover:text-white"
                  title="Add new local folder"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {isAddingFolder && (
              <form onSubmit={handleCreateFolder} className="mt-2 px-1">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Folder name..."
                  autoFocus
                  className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-white placeholder-zinc-500 focus:outline-none"
                />
              </form>
            )}

            <div className="mt-2 space-y-0.5">
              {/* Root Folder Entry with Collapse All Button */}
              <div
                onClick={() => onSelectFolder(activeFolder === '/' ? null : '/')}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (onContextMenuTarget) {
                    onContextMenuTarget(e, { type: 'folder', folder: '/' });
                  }
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  activeFolder === '/'
                    ? 'bg-sky-950/50 text-sky-300 border border-sky-800/50'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
                title="Root: Show all assets across all folders (/)"
              >
                <div className="flex items-center gap-1.5 truncate">
                  <button
                    type="button"
                    title={isRootCollapsed ? 'Expand folders' : 'Collapse all folders'}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleRootCollapse();
                    }}
                    className="p-0.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
                  >
                    {isRootCollapsed ? (
                      <ChevronRight className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <FolderRoot className={`h-3.5 w-3.5 shrink-0 ${activeFolder === '/' ? 'text-amber-400' : 'text-zinc-500'}`} />
                  <span className="truncate font-semibold">Root (All Folders)</span>
                </div>
                <span className="ml-1 shrink-0 text-[11px] text-zinc-500 font-mono">
                  {images.length}
                </span>
              </div>

              {/* Subfolders list (hidden when Root is collapsed) */}
              {!isRootCollapsed && (
                <div className="pl-1 space-y-0.5">
                  {folderViewMode === 'tree' && vaultFolderTree.length > 0 ? (
                    renderVaultTree(vaultFolderTree)
                  ) : (
                    displayFolders.map((folder) => {
                      const isActive = activeFolder === folder;
                      return (
                        <button
                          key={folder}
                          type="button"
                          onClick={() => onSelectFolder(isActive ? null : folder)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (onContextMenuTarget) {
                              onContextMenuTarget(e, { type: 'folder', folder });
                            }
                          }}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                            isActive
                              ? 'bg-sky-950/50 text-sky-300 border border-sky-800/50'
                              : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate">
                            <Folder className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-sky-400' : 'text-zinc-500'}`} />
                            <span className="truncate">{folder}</span>
                          </div>
                          <span className="text-[11px] text-zinc-500 shrink-0 ml-1">
                            {folderCounts[folder] || 0}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Categories & Custom Categories */}
          <div>
            <div className="flex items-center justify-between px-2 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
              <div className="flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5" />
                <span>Media Type</span>
              </div>
              <button
                type="button"
                onClick={() => setIsAddingCat(!isAddingCat)}
                className="text-zinc-400 hover:text-white"
                title="Add custom category"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {isAddingCat && (
              <form onSubmit={handleCreateCategory} className="mt-2 px-1">
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="New Category..."
                  autoFocus
                  className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-white placeholder-zinc-500 focus:outline-none"
                />
              </form>
            )}

            <div className="mt-2 space-y-0.5">
              {/* Animations Media Type */}
              <button
                type="button"
                onClick={() => onSelectCategory(activeCategory === 'Animations' ? null : 'Animations')}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  activeCategory === 'Animations'
                    ? 'bg-emerald-950/50 text-emerald-300 border border-emerald-700/50 shadow-xs'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Play className="h-3.5 w-3.5 text-emerald-400 fill-emerald-400" />
                  <span>Animations</span>
                </div>
                <span className="text-[10px] font-mono font-bold text-emerald-300 bg-emerald-950 px-1.5 py-0.5 rounded border border-emerald-800/40">
                  {animatedCount}
                </span>
              </button>

              {/* Photos Media Type */}
              <button
                type="button"
                onClick={() => onSelectCategory(activeCategory === 'Photos' ? null : 'Photos')}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  activeCategory === 'Photos'
                    ? 'bg-sky-950/50 text-sky-300 border border-sky-700/50 shadow-xs'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <FileCode className="h-3.5 w-3.5 text-sky-400" />
                  <span>Photos</span>
                </div>
                <span className="text-[10px] font-mono font-bold text-sky-300 bg-sky-950 px-1.5 py-0.5 rounded border border-sky-800/40">
                  {Math.max(0, images.length - animatedCount)}
                </span>
              </button>

              {categories
                .filter((c) => c !== 'All' && c !== 'Favorites' && c !== 'Animations' && c !== 'Photos' && ((categoryCounts[c] || 0) > 0 || activeCategory === c))
                .map((cat) => {
                  const isActive = activeCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => onSelectCategory(isActive ? null : cat)}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-violet-950/50 text-violet-300 border border-violet-800/50'
                          : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                      }`}
                    >
                      <span className="truncate">{cat}</span>
                      <span className="text-[11px] text-zinc-500 shrink-0 ml-1">
                        {categoryCounts[cat] || 0}
                      </span>
                    </button>
                  );
                })}
              {categories.filter((c) => c !== 'All' && c !== 'Favorites' && c !== 'Animations' && c !== 'Photos' && ((categoryCounts[c] || 0) > 0 || activeCategory === c)).length === 0 && !isAddingCat && (
                <div className="px-2 py-1 text-[11px] text-zinc-600 italic">No custom categories</div>
              )}
            </div>
          </div>

          {/* Format Selector */}
          <div>
            <div className="px-2 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
              File Formats
            </div>
            <div className="mt-2 flex flex-wrap gap-1 px-1">
              {formats.map((fmt) => {
                const isSelected = activeFormat === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => onSelectFormat(isSelected ? null : fmt.id)}
                    className={`flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase border transition-colors ${
                      isSelected
                        ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                        : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                    }`}
                  >
                    <span>{fmt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Booru Tag Filter Cloud */}
          <div>
            <div className="flex items-center justify-between px-2 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
              <div className="flex items-center gap-1.5">
                <TagIcon className="h-3.5 w-3.5 text-sky-400" />
                <span>Booru Tags ({filteredTags.length})</span>
              </div>
              <div className="flex items-center gap-2">
                {onOpenTagManager && (
                  <button
                    type="button"
                    onClick={onOpenTagManager}
                    className="flex items-center gap-1 text-[10px] text-sky-400 hover:text-sky-300 font-medium transition-colors"
                    title="Manage Booru tags & custom categories"
                  >
                    <SlidersHorizontal className="h-3 w-3" />
                    <span>Manage</span>
                  </button>
                )}
                {selectedTagNames.length > 0 && (
                  <button
                    type="button"
                    onClick={() => selectedTagNames.forEach((t) => onToggleTagFilter(t))}
                    className="text-[10px] text-rose-400 hover:underline"
                  >
                    Reset ({selectedTagNames.length})
                  </button>
                )}
              </div>
            </div>

            {/* Tag search & category tab */}
            <div className="mt-2 space-y-1.5 px-1">
              <input
                type="text"
                value={tagFilterSearch}
                onChange={(e) => setTagFilterSearch(e.target.value)}
                placeholder="Filter tags..."
                className="w-full rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-white placeholder-zinc-500 focus:outline-none"
              />

              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedTagCategory('all')}
                  style={{
                    color: selectedTagCategory === 'all' ? '#fff' : '#71717a',
                    backgroundColor: selectedTagCategory === 'all' ? '#27272a' : 'transparent',
                  }}
                  className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                >
                  All
                </button>
                {customTagCategories.map((tc) => (
                  <button
                    key={tc.id}
                    type="button"
                    onClick={() => setSelectedTagCategory(tc.id)}
                    style={{
                      color: selectedTagCategory === tc.id ? (tc.color || '#fff') : '#71717a',
                      backgroundColor: selectedTagCategory === tc.id ? '#27272a' : 'transparent',
                    }}
                    className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                  >
                    {tc.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-2.5 rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-2.5 max-h-72 overflow-y-auto modern-scrollbar overscroll-contain flex flex-wrap content-start gap-1.5">
              {filteredTags.length === 0 ? (
                <div className="flex w-full items-center justify-center py-4 text-xs text-zinc-500">
                  No matching booru tags found
                </div>
              ) : (
                <>
                  {filteredTags
                    .slice(0, showAllTags ? undefined : 100)
                    .map(({ tag, count }) => {
                      const isSelected = selectedTagNames.includes(tag.name);
                      return (
                        <div
                          key={tag.name}
                          onClick={() => onToggleTagFilter(tag.name)}
                          className={`cursor-pointer transition-transform ${
                            isSelected
                              ? 'ring-2 ring-white ring-offset-1 ring-offset-zinc-950 rounded-md scale-105'
                              : 'opacity-85 hover:opacity-100'
                          }`}
                        >
                          <TagPill
                            name={tag.name}
                            category={tag.category}
                            customCategories={customTagCategories}
                            count={count}
                            size="sm"
                          />
                        </div>
                      );
                    })}
                  {filteredTags.length > 100 && (
                    <button
                      type="button"
                      onClick={() => setShowAllTags(!showAllTags)}
                      className="w-full mt-1.5 rounded-lg border border-zinc-700/80 bg-zinc-800/80 py-1 text-center text-[10px] font-semibold text-sky-400 hover:bg-zinc-700 hover:text-white transition-colors"
                    >
                      {showAllTags
                        ? 'Show Less'
                        : `Show All (${filteredTags.length} tags)`}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
