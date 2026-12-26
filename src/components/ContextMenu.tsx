import React, { useEffect, useRef } from 'react';
import {
  Eye,
  Tag,
  Heart,
  RotateCw,
  FlipHorizontal,
  Download,
  Trash2,
  Copy,
  Search,
  Info,
  RefreshCw,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Lock,
  Unlock,
  CheckSquare,
  Square,
  Layers,
  Settings,
  FolderTree,
  Edit3,
  Move,
  ExternalLink,
  FileText,
  Upload,
  Globe
} from 'lucide-react';
import { ContextMenuState, ImageItem, Vault } from '../types';
import { isVaultLocked, isVaultUnlocked } from '../utils/vault';

interface ContextMenuProps {
  state: ContextMenuState;
  onClose: () => void;
  onOpenViewer: (item: ImageItem) => void;
  onToggleFavorite: (ids: string[]) => void;
  onOpenTagModal: (item: ImageItem) => void;
  onOpenBulkTag: (ids: string[]) => void;
  onRotate: (ids: string[]) => void;
  onFlipH: (ids: string[]) => void;
  onDownload: (items: ImageItem[]) => void;
  onDelete: (ids: string[]) => void;
  onFindDuplicatesOf: (item?: ImageItem) => void;
  onOpenInfo: (item: ImageItem) => void;
  onRescanVault: (vaultId: string) => void;
  onRenameItem?: (item: ImageItem) => void;
  onMoveItem?: (items: ImageItem[]) => void;
  onCopyFileName?: (item: ImageItem) => void;
  onCopyFilePath?: (item: ImageItem) => void;
  onRevealItem?: (item: ImageItem) => void;
  onCreateSubfolder?: (parentFolder?: string) => void;
  onRenameFolder?: (folderPath: string) => void;
  onMoveFolder?: (folderPath: string) => void;
  onDeleteFolder?: (folderPath: string) => void;
  onRevealFolder?: (folderPath: string) => void;
  onImportFiles?: (targetFolder?: string) => void;
  onImportFolder?: (targetFolder?: string) => void;
  onOpenGalleryDl?: () => void;
  onSelectFolder?: (folder: string | null) => void;
  onSelectActiveVault?: (vaultId: string) => void;
  onOpenVaultManager?: () => void;
  onOpenDuplicates?: (scopeFolder?: string) => void;
  onOpenSettings?: () => void;
  onSelectAll?: () => void;
  onClearSelection?: () => void;
  onInvertSelection?: () => void;
  onBulkChangeCategory?: (category: string) => void;
  categories?: string[];
  onToggleRecursiveSubfolders?: () => void;
  onToggleFolderViewMode?: () => void;
  activeVault?: Vault | null;
  vaultUnlockState?: Record<string, boolean>;
}

interface UniversalMenuItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  shortcut?: string;
  danger?: boolean;
  onClick: () => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
  state,
  onClose,
  onOpenViewer,
  onToggleFavorite,
  onOpenTagModal,
  onOpenBulkTag,
  onRotate,
  onFlipH,
  onDownload,
  onDelete,
  onFindDuplicatesOf,
  onOpenInfo,
  onRescanVault,
  onRenameItem,
  onMoveItem,
  onCopyFileName,
  onCopyFilePath,
  onRevealItem,
  onCreateSubfolder,
  onRenameFolder,
  onMoveFolder,
  onDeleteFolder,
  onRevealFolder,
  onImportFiles,
  onImportFolder,
  onOpenGalleryDl,
  onSelectFolder,
  onSelectActiveVault,
  onOpenVaultManager,
  onOpenDuplicates,
  onOpenSettings,
  onSelectAll,
  onClearSelection,
  onInvertSelection,
  onBulkChangeCategory,
  categories,
  onToggleRecursiveSubfolders,
  onToggleFolderViewMode,
  activeVault,
  vaultUnlockState,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleScroll = () => onClose();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  if (!state.visible) return null;

  const targetType = state.targetType || (state.targetItem ? 'image' : 'canvas');
  const target = state.targetItem;
  const isMultiple = state.selectedIds && state.selectedIds.length > 1;
  const activeIds = isMultiple ? state.selectedIds : target ? [target.id] : [];
  const activeItems: ImageItem[] = isMultiple || !target ? [] : [target];

  const menuItems: (UniversalMenuItem | { id: string; isSeparator: true })[] = [];

  // =========================================================================
  // 1. IMAGE OR SELECTION TARGET
  // =========================================================================
  if (targetType === 'image' || targetType === 'selection') {
    if (!isMultiple && target) {
      menuItems.push({
        id: 'open-viewer',
        label: 'Open in Full Viewer',
        icon: <Eye className="h-4 w-4 text-sky-400" />,
        shortcut: 'Enter',
        onClick: () => onOpenViewer(target),
      });

      if (onRenameItem) {
        menuItems.push({
          id: 'rename-file',
          label: 'Rename File...',
          icon: <Edit3 className="h-4 w-4 text-sky-400" />,
          shortcut: 'F2',
          onClick: () => onRenameItem(target),
        });
      }

      menuItems.push({
        id: 'copy-filename',
        label: 'Copy File Name',
        icon: <FileText className="h-4 w-4 text-zinc-400" />,
        onClick: async () => {
          if (onCopyFileName) onCopyFileName(target);
          else {
            try {
              await navigator.clipboard.writeText(target.name);
            } catch (_) {}
          }
        },
      });

      menuItems.push({
        id: 'copy-filepath',
        label: 'Copy Full Path',
        icon: <Copy className="h-4 w-4 text-zinc-400" />,
        onClick: async () => {
          if (onCopyFilePath) onCopyFilePath(target);
          else {
            const p = (target as any).fullPath || target.vaultRootPath || target.src;
            try {
              await navigator.clipboard.writeText(p);
            } catch (_) {}
          }
        },
      });

      if (onMoveItem) {
        menuItems.push({
          id: 'move-file',
          label: 'Move to Folder...',
          icon: <Move className="h-4 w-4 text-amber-400" />,
          onClick: () => onMoveItem([target]),
        });
      }

      if (onRevealItem) {
        menuItems.push({
          id: 'reveal-file',
          label: 'Show in File Manager',
          icon: <ExternalLink className="h-4 w-4 text-zinc-400" />,
          onClick: () => onRevealItem(target),
        });
      }

      menuItems.push({ id: 'sep-fs', isSeparator: true });

      menuItems.push({
        id: 'favorite',
        label: target.isFavorite ? 'Remove from Favorites' : 'Add to Favorites',
        icon: <Heart className={`h-4 w-4 ${target.isFavorite ? 'fill-rose-500 text-rose-500' : 'text-zinc-400'}`} />,
        shortcut: 'S',
        onClick: () => onToggleFavorite([target.id]),
      });
      menuItems.push({
        id: 'edit-tags',
        label: `Edit Booru Tags (${target.tags.length})`,
        icon: <Tag className="h-4 w-4 text-emerald-400" />,
        shortcut: 'T',
        onClick: () => onOpenTagModal(target),
      });
      menuItems.push({
        id: 'view-info',
        label: 'Inspect Metadata / EXIF',
        icon: <Info className="h-4 w-4 text-amber-400" />,
        shortcut: 'I',
        onClick: () => onOpenInfo(target),
      });
      menuItems.push({
        id: 'find-duplicates',
        label: 'Find Duplicates / Similar',
        icon: <Search className="h-4 w-4 text-violet-400" />,
        onClick: () => onFindDuplicatesOf(target),
      });
      menuItems.push({ id: 'sep-1', isSeparator: true });
      menuItems.push({
        id: 'rotate',
        label: 'Rotate 90° Clockwise',
        icon: <RotateCw className="h-4 w-4 text-zinc-400" />,
        shortcut: 'R',
        onClick: () => onRotate([target.id]),
      });
      menuItems.push({
        id: 'flip-h',
        label: 'Flip Horizontally',
        icon: <FlipHorizontal className="h-4 w-4 text-zinc-400" />,
        shortcut: 'H',
        onClick: () => onFlipH([target.id]),
      });
      menuItems.push({
        id: 'download',
        label: 'Download File',
        icon: <Download className="h-4 w-4 text-blue-400" />,
        onClick: () => onDownload([target]),
      });
      menuItems.push({ id: 'sep-2', isSeparator: true });
      menuItems.push({
        id: 'delete',
        label: 'Delete File',
        icon: <Trash2 className="h-4 w-4" />,
        shortcut: 'Del',
        danger: true,
        onClick: () => onDelete([target.id]),
      });
      menuItems.push({ id: 'sep-sel-single', isSeparator: true });
      if (onSelectAll) {
        menuItems.push({
          id: 'select-all',
          label: 'Select All',
          shortcut: 'Ctrl+A',
          icon: <CheckSquare className="h-4 w-4 text-zinc-400" />,
          onClick: () => onSelectAll(),
        });
      }
      if (onClearSelection) {
        menuItems.push({
          id: 'clear-sel',
          label: 'Deselect (Close Selection)',
          shortcut: 'Esc',
          icon: <Square className="h-4 w-4 text-zinc-400" />,
          onClick: () => onClearSelection(),
        });
      }
    } else if (isMultiple) {
      if (onMoveItem) {
        menuItems.push({
          id: 'bulk-move',
          label: `Move Selected (${activeIds.length} items)...`,
          icon: <Move className="h-4 w-4 text-amber-400" />,
          onClick: () => onMoveItem(activeItems),
        });
      }
      menuItems.push({
        id: 'bulk-tag',
        label: `Bulk Tag (${activeIds.length} items)`,
        icon: <Tag className="h-4 w-4 text-emerald-400" />,
        shortcut: 'T',
        onClick: () => onOpenBulkTag(activeIds),
      });
      menuItems.push({
        id: 'bulk-favorite',
        label: `Toggle Favorites (${activeIds.length} items)`,
        icon: <Heart className="h-4 w-4 text-rose-400" />,
        shortcut: 'S',
        onClick: () => onToggleFavorite(activeIds),
      });
      menuItems.push({
        id: 'bulk-rotate',
        label: `Rotate 90° (${activeIds.length} items)`,
        icon: <RotateCw className="h-4 w-4 text-zinc-400" />,
        shortcut: 'R',
        onClick: () => onRotate(activeIds),
      });
      menuItems.push({
        id: 'bulk-download',
        label: `Download (${activeIds.length} items)`,
        icon: <Download className="h-4 w-4 text-blue-400" />,
        onClick: () => onDownload(activeItems),
      });
      menuItems.push({ id: 'sep-bulk', isSeparator: true });
      if (onSelectAll) {
        menuItems.push({
          id: 'select-all',
          label: 'Select All',
          shortcut: 'Ctrl+A',
          icon: <CheckSquare className="h-4 w-4 text-zinc-400" />,
          onClick: () => onSelectAll(),
        });
      }
      if (onInvertSelection) {
        menuItems.push({
          id: 'invert-sel',
          label: 'Invert Selection',
          icon: <FlipHorizontal className="h-4 w-4 text-zinc-400" />,
          onClick: () => onInvertSelection(),
        });
      }
      if (onClearSelection) {
        menuItems.push({
          id: 'clear-sel',
          label: `Deselect All (${activeIds.length} items)`,
          shortcut: 'Esc',
          icon: <Square className="h-4 w-4 text-zinc-400" />,
          onClick: () => onClearSelection(),
        });
      }
      menuItems.push({
        id: 'bulk-delete',
        label: `Delete Selected (${activeIds.length})`,
        icon: <Trash2 className="h-4 w-4" />,
        shortcut: 'Del',
        danger: true,
        onClick: () => onDelete(activeIds),
      });
    }
  }

  // =========================================================================
  // 2. FOLDER TARGET
  // =========================================================================
  else if (targetType === 'folder') {
    const folderName = state.targetFolder || 'Selected Folder';
    menuItems.push({
      id: 'open-folder',
      label: `Filter by "${folderName}"`,
      icon: <FolderOpen className="h-4 w-4 text-sky-400" />,
      onClick: () => onSelectFolder && onSelectFolder(folderName),
    });

    if (onImportFiles) {
      menuItems.push({
        id: 'add-images-folder',
        label: `Add Images to "${folderName}"...`,
        icon: <Upload className="h-4 w-4 text-emerald-400" />,
        onClick: () => onImportFiles(folderName),
      });
    }

    if (onImportFolder) {
      menuItems.push({
        id: 'import-folder-into',
        label: `Import Folder into "${folderName}"...`,
        icon: <FolderPlus className="h-4 w-4 text-amber-400" />,
        onClick: () => onImportFolder(folderName),
      });
    }

    if (onOpenDuplicates) {
      menuItems.push({
        id: 'duplicates-in-folder',
        label: `Find Duplicates in "${folderName}"`,
        icon: <Copy className="h-4 w-4 text-violet-400" />,
        onClick: () => onOpenDuplicates(folderName),
      });
    }

    menuItems.push({ id: 'sep-folder-actions', isSeparator: true });

    if (onCreateSubfolder) {
      menuItems.push({
        id: 'create-subfolder',
        label: 'New Subfolder...',
        icon: <FolderPlus className="h-4 w-4 text-emerald-400" />,
        onClick: () => onCreateSubfolder(folderName),
      });
    }

    if (onRenameFolder) {
      menuItems.push({
        id: 'rename-folder',
        label: 'Rename Folder...',
        icon: <Edit3 className="h-4 w-4 text-sky-400" />,
        onClick: () => onRenameFolder(folderName),
      });
    }

    if (onMoveFolder) {
      menuItems.push({
        id: 'move-folder',
        label: 'Move Folder to...',
        icon: <Move className="h-4 w-4 text-amber-400" />,
        onClick: () => onMoveFolder(folderName),
      });
    }

    if (onRevealFolder) {
      menuItems.push({
        id: 'reveal-folder',
        label: 'Show in File Manager',
        icon: <ExternalLink className="h-4 w-4 text-zinc-400" />,
        onClick: () => onRevealFolder(folderName),
      });
    }

    if (onDeleteFolder) {
      menuItems.push({
        id: 'delete-folder',
        label: 'Delete Folder...',
        icon: <Trash2 className="h-4 w-4" />,
        danger: true,
        onClick: () => onDeleteFolder(folderName),
      });
    }

    menuItems.push({ id: 'sep-folder', isSeparator: true });

    if (activeVault) {
      menuItems.push({
        id: 'rescan-folder-vault',
        label: `Rescan Vault "${activeVault.name}"`,
        icon: <RefreshCw className="h-4 w-4 text-amber-400" />,
        onClick: () => onRescanVault(activeVault.id),
      });
    }
    menuItems.push({
      id: 'clear-folder-filter',
      label: 'Show All Folders',
      icon: <Layers className="h-4 w-4 text-zinc-400" />,
      onClick: () => onSelectFolder && onSelectFolder(null),
    });
  }

  // =========================================================================
  // 3. VAULT TARGET
  // =========================================================================
  else if (targetType === 'vault') {
    const vault = state.targetVault || activeVault;
    if (vault) {
      const isLocked = isVaultLocked(vault) && !isVaultUnlocked(vault, vaultUnlockState);
      if (isLocked) {
        menuItems.push({
          id: 'locked-vault-info',
          label: 'Vault: "••••••••" (Locked)',
          icon: <Lock className="h-4 w-4 text-rose-400" />,
          onClick: () => onOpenVaultManager && onOpenVaultManager(),
        });
        menuItems.push({
          id: 'unlock-vault',
          label: 'Unlock Vault with PIN...',
          icon: <Unlock className="h-4 w-4 text-amber-400" />,
          onClick: () => onOpenVaultManager && onOpenVaultManager(),
        });
        menuItems.push({
          id: 'manage-vault',
          label: 'Manage Vault Paths & Settings',
          icon: <Settings className="h-4 w-4 text-zinc-300" />,
          onClick: () => onOpenVaultManager && onOpenVaultManager(),
        });
      } else {
        menuItems.push({
          id: 'switch-vault',
          label: `Select Vault: "${vault.name}"`,
          icon: <HardDrive className="h-4 w-4 text-amber-400" />,
          onClick: () => onSelectActiveVault && onSelectActiveVault(vault.id),
        });

        if (onImportFiles) {
          menuItems.push({
            id: 'add-images-vault',
            label: `Add Images to Vault "${vault.name}"...`,
            icon: <Upload className="h-4 w-4 text-emerald-400" />,
            onClick: () => onImportFiles(),
          });
        }

        if (onImportFolder) {
          menuItems.push({
            id: 'import-folder-vault',
            label: `Import Folder into Vault...`,
            icon: <FolderPlus className="h-4 w-4 text-amber-400" />,
            onClick: () => onImportFolder(),
          });
        }

        if (onOpenDuplicates) {
          menuItems.push({
            id: 'duplicates-in-vault',
            label: `Find Duplicates in Vault`,
            icon: <Copy className="h-4 w-4 text-violet-400" />,
            onClick: () => onOpenDuplicates(),
          });
        }

        menuItems.push({
          id: 'rescan-this-vault',
          label: 'Rescan / Sync Media Files',
          icon: <RefreshCw className="h-4 w-4 text-emerald-400" />,
          onClick: () => onRescanVault(vault.id),
        });
        menuItems.push({
          id: 'manage-vault',
          label: 'Manage Vault Paths & Settings',
          icon: <Settings className="h-4 w-4 text-zinc-300" />,
          onClick: () => onOpenVaultManager && onOpenVaultManager(),
        });
      }
    }
  }

  // =========================================================================
  // 4. CANVAS / BACKGROUND / GLOBAL TARGET
  // =========================================================================
  else {
    if (onImportFiles) {
      menuItems.push({
        id: 'import-files-canvas',
        label: 'Add Images (Import Files)',
        icon: <Upload className="h-4 w-4 text-emerald-400" />,
        onClick: () => onImportFiles(),
      });
    }

    if (onImportFolder) {
      menuItems.push({
        id: 'import-folder-canvas',
        label: 'Import Local Folder',
        icon: <FolderPlus className="h-4 w-4 text-amber-400" />,
        onClick: () => onImportFolder(),
      });
    }

    if (onCreateSubfolder) {
      menuItems.push({
        id: 'create-folder-canvas',
        label: 'Create New Folder...',
        icon: <Folder className="h-4 w-4 text-sky-400" />,
        onClick: () => onCreateSubfolder(),
      });
    }

    if (onOpenGalleryDl) {
      menuItems.push({
        id: 'gallery-dl-canvas',
        label: 'Download via gallery-dl',
        icon: <Globe className="h-4 w-4 text-sky-400" />,
        onClick: () => onOpenGalleryDl(),
      });
    }

    menuItems.push({ id: 'sep-canvas-import', isSeparator: true });

    if (activeVault) {
      menuItems.push({
        id: 'rescan-active-vault',
        label: `Rescan Vault: "${activeVault.name}"`,
        icon: <RefreshCw className="h-4 w-4 text-amber-400" />,
        onClick: () => onRescanVault(activeVault.id),
      });
    }
    menuItems.push({
      id: 'select-all',
      label: 'Select All Visible Images',
      icon: <CheckSquare className="h-4 w-4 text-sky-400" />,
      shortcut: 'Ctrl+A',
      onClick: () => onSelectAll && onSelectAll(),
    });
    if (state.selectedIds && state.selectedIds.length > 0) {
      if (onInvertSelection) {
        menuItems.push({
          id: 'canvas-invert-selection',
          label: 'Invert Selection',
          icon: <FlipHorizontal className="h-4 w-4 text-zinc-400" />,
          onClick: () => onInvertSelection(),
        });
      }
      menuItems.push({
        id: 'clear-selection',
        label: `Deselect All (${state.selectedIds.length} items)`,
        icon: <Square className="h-4 w-4 text-zinc-400" />,
        shortcut: 'Esc',
        onClick: () => onClearSelection && onClearSelection(),
      });
    }
    menuItems.push({ id: 'sep-canvas-1', isSeparator: true });
    menuItems.push({
      id: 'find-duplicates-canvas',
      label: 'Duplicate Cleaner',
      icon: <Search className="h-4 w-4 text-violet-400" />,
      onClick: () => onOpenDuplicates && onOpenDuplicates(),
    });
    menuItems.push({
      id: 'toggle-view-mode',
      label: 'Toggle Tree / List Folder View',
      icon: <FolderTree className="h-4 w-4 text-zinc-300" />,
      onClick: () => onToggleFolderViewMode && onToggleFolderViewMode(),
    });
    menuItems.push({
      id: 'vault-manager-canvas',
      label: 'Vault & Storage Locations',
      icon: <HardDrive className="h-4 w-4 text-amber-300" />,
      onClick: () => onOpenVaultManager && onOpenVaultManager(),
    });
    menuItems.push({
      id: 'settings-canvas',
      label: 'Application Settings',
      icon: <Settings className="h-4 w-4 text-zinc-400" />,
      onClick: () => onOpenSettings && onOpenSettings(),
    });
  }

  // Screen boundary collision adjustment
  const menuWidth = 240;
  const menuHeight = Math.min(menuItems.length * 36 + 24, 460);
  const adjustedX = Math.min(state.x, window.innerWidth - menuWidth - 12);
  const adjustedY = Math.min(state.y, Math.max(window.innerHeight - menuHeight - 12, 10));

  return (
    <div
      id="global-context-menu"
      ref={menuRef}
      style={{ left: `${Math.max(adjustedX, 6)}px`, top: `${adjustedY}px` }}
      className="fixed z-[100] w-60 rounded-xl border border-zinc-800 bg-zinc-950/95 py-1.5 text-xs text-zinc-200 shadow-2xl backdrop-blur-md animate-in fade-in zoom-in-95 duration-100"
    >
      {isMultiple && (
        <div className="border-b border-zinc-800/80 px-3 py-1.5 text-[11px] font-medium text-zinc-400">
          {activeIds.length} items selected
        </div>
      )}
      {menuItems.map((item) => {
        if ('isSeparator' in item) {
          return <div key={item.id} className="my-1 border-t border-zinc-800/80" />;
        }
        return (
          <button
            key={item.id}
            id={`ctx-${item.id}`}
            onClick={() => {
              try {
                item.onClick();
              } finally {
                onClose();
              }
            }}
            className={`flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors ${
              item.danger
                ? 'text-rose-400 hover:bg-rose-500/10 hover:text-rose-300'
                : 'hover:bg-zinc-800/80 hover:text-white'
            }`}
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
            {item.shortcut && <span className="ml-auto text-[10px] text-zinc-500">{item.shortcut}</span>}
          </button>
        );
      })}
    </div>
  );
};
