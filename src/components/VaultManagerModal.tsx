import React, { useState, useRef, useMemo } from 'react';
import {
  X,
  HardDrive,
  FolderPlus,
  FolderTree,
  FolderInput,
  RefreshCw,
  Trash2,
  Check,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  List,
  AlertCircle,
  ChevronRight,
  ChevronDown,
  Folder,
  Plus,
  KeyRound,
  Database,
  Pause,
  Play,
  Square
} from 'lucide-react';
import { ImageItem, Vault } from '../types';
import {
  buildFolderTree,
  clearVaultPin,
  createVault,
  deduplicateVaults,
  convertDiscoveredFilesToItems,
  convertServerFilesToItems,
  FolderTreeNode,
  isValidVaultPath,
  isVaultLocked,
  normalizeHomePath,
  parseRecursiveFileList,
  scanDirectoryHandleRecursively,
  scanVaultViaBackend,
  setVaultPin,
  VaultScanProgress,
  verifyVaultPin,
} from '../utils/vault';
import { formatBytes } from '../utils/storage';
import { useTaskManagerTasks, taskManager } from '../utils/taskManager';

interface VaultManagerModalProps {
  vaults: Vault[];
  activeVaultId: string | null;
  images: ImageItem[];
  onSelectActiveVault: (vaultId: string | null) => void;
  onSaveVaults: (vaults: Vault[]) => void;
  onAddImages: (newImages: ImageItem[]) => void;
  onRescanVault: (vaultId: string) => void | Promise<void>;
  onClose: () => void;
  vaultUnlockState?: Record<string, boolean>;
  onUnlockVault?: (vaultId: string) => void;
  onLockVault?: (vaultId: string) => void;
}

export const VaultManagerModal: React.FC<VaultManagerModalProps> = ({
  vaults,
  activeVaultId,
  images,
  onSelectActiveVault,
  onSaveVaults,
  onAddImages,
  onRescanVault,
  onClose,
  vaultUnlockState,
  onUnlockVault,
  onLockVault,
}) => {
  const [selectedVaultId, setSelectedVaultId] = useState<string>(
    activeVaultId || (vaults.length > 0 ? vaults[0].id : '')
  );

  // Add vault form
  const [isAddingVault, setIsAddingVault] = useState<boolean>(false);
  const [newVaultName, setNewVaultName] = useState<string>('');
  const [newVaultPath, setNewVaultPath] = useState<string>('');
  const [newVaultPaths, setNewVaultPaths] = useState<string[]>([]);

  // Path CRUD for selected vault
  const [newPathInput, setNewPathInput] = useState<string>('');
  const [pathError, setPathError] = useState<string>('');

  // PIN state
  const [pinInput, setPinInput] = useState<string>('');
  const [pinHint, setPinHint] = useState<string>('');
  const [showPin, setShowPin] = useState<boolean>(false);
  const [pinError, setPinError] = useState<string>('');
  const [unlocking, setUnlocking] = useState<boolean>(false);

  // Unified Add Vault with PIN lock state
  const [newVaultLockEnabled, setNewVaultLockEnabled] = useState<boolean>(false);
  const [newVaultPin, setNewVaultPin] = useState<string>('');
  const [newVaultPinConfirm, setNewVaultPinConfirm] = useState<string>('');
  const [newVaultPinHint, setNewVaultPinHint] = useState<string>('');
  const [newVaultPinShow, setNewVaultPinShow] = useState<boolean>(false);

  // Secure PIN removal state
  const [isRemovingPin, setIsRemovingPin] = useState<boolean>(false);
  const [removePinInput, setRemovePinInput] = useState<string>('');
  const [removePinError, setRemovePinError] = useState<string>('');
  const [isVerifyingRemovePin, setIsVerifyingRemovePin] = useState<boolean>(false);

  // Scan state
  const [scanProgress, setScanProgress] = useState<VaultScanProgress | null>(null);
  const [isProcessingFiles, setIsProcessingFiles] = useState<boolean>(false);
  const [processingStatus, setProcessingStatus] = useState<string>('');

  // Tree expansion
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set());
  const [sideView, setSideView] = useState<'tree' | 'list'>('tree');

  const folderInputRef = useRef<HTMLInputElement>(null);

  const tasks = useTaskManagerTasks();
  const scanTasks = tasks.filter((t) => t.type === 'scan' && (t.status === 'running' || t.status === 'paused'));

  const { canonicalVaults, idMapping } = useMemo(() => deduplicateVaults(vaults, images), [vaults, images]);
  const displayVaults = canonicalVaults.length > 0 ? canonicalVaults : vaults;

  const resolvedSelectedId = (selectedVaultId && idMapping[selectedVaultId]) ? idMapping[selectedVaultId] : selectedVaultId;
  const selectedVault = displayVaults.find((v) => v.id === resolvedSelectedId) || displayVaults[0];
  const activeVaultScan = selectedVault ? scanTasks.find((t) => t.id === `scan-${selectedVault.id}`) : undefined;
  const anyScanTask = scanTasks[0];
  const isSelectedVaultScanning = Boolean(activeVaultScan && activeVaultScan.status === 'running');

  const folderTree = React.useMemo(() => {
    if (!selectedVault) return [];
    return buildFolderTree(selectedVault.subfolders || [], images, selectedVault.id);
  }, [selectedVault, images]);

  const flatFolders = React.useMemo(() => {
    const flatten = (nodes: FolderTreeNode[], depth = 0): { node: FolderTreeNode; depth: number }[] =>
      nodes.flatMap((n) => [{ node: n, depth }, ...flatten(n.children, depth + 1)]);
    return flatten(folderTree);
  }, [folderTree]);

  const toggleExpand = (path: string) => {
    setExpandedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const updateVault = (vaultId: string, updater: (v: Vault) => Vault) => {
    const next = vaults.map((v) => (v.id === vaultId ? updater(v) : v));
    onSaveVaults(next);
  };

  // ------------------------------------------------------------------
  // Paths management
  // ------------------------------------------------------------------

  const handleAddPath = () => {
    const p = normalizeHomePath(newPathInput);
    if (!p) return;
    if (!isValidVaultPath(p)) {
      setPathError('Path must be absolute (start with / or ~/).');
      return;
    }
    if (!selectedVault) return;
    if (selectedVault.folderPaths.includes(p)) {
      setPathError('Path already added to this vault.');
      return;
    }
    setPathError('');
    setNewPathInput('');
    updateVault(selectedVault.id, (v) => ({ ...v, folderPaths: [...v.folderPaths, p] }));
  };

  const handleRemovePath = (p: string) => {
    if (!selectedVault) return;
    if (selectedVault.folderPaths.length <= 1) {
      setPathError('A vault must have at least one folder path.');
      return;
    }
    setPathError('');
    const folderPaths = selectedVault.folderPaths.filter((x) => x !== p);
    updateVault(selectedVault.id, (v) => ({ ...v, folderPaths }));
  };

  // ------------------------------------------------------------------
  // PIN management
  // ------------------------------------------------------------------

  const handleSetPin = async () => {
    if (!selectedVault) return;
    try {
      const updated = await setVaultPin(selectedVault, pinInput, pinHint);
      updateVault(selectedVault.id, () => updated);
      setPinInput('');
      setPinHint('');
      setPinError('');
    } catch (err: any) {
      setPinError(err.message || 'Could not set PIN.');
    }
  };

  const handleUnlock = async () => {
    if (!selectedVault) return;
    setUnlocking(true);
    const ok = await verifyVaultPin(selectedVault, pinInput);
    setUnlocking(false);
    if (ok) {
      // Session unlock: keep pin, but grant access by remembering a session token.
      sessionStorage.setItem(`vf_unlock_${selectedVault.id}`, selectedVault.pin);
      onUnlockVault?.(selectedVault.id);
      setPinInput('');
      setPinError('');
    } else {
      setPinError('Wrong PIN.');
    }
  };

  const handleConfirmRemovePin = async () => {
    if (!selectedVault) return;
    if (!removePinInput.trim()) {
      setRemovePinError('Please enter the current PIN.');
      return;
    }
    setIsVerifyingRemovePin(true);
    const ok = await verifyVaultPin(selectedVault, removePinInput.trim());
    setIsVerifyingRemovePin(false);
    if (ok) {
      updateVault(selectedVault.id, (v) => clearVaultPin(v));
      try {
        sessionStorage.removeItem(`vf_unlock_${selectedVault.id}`);
      } catch {}
      onLockVault?.(selectedVault.id);
      setIsRemovingPin(false);
      setRemovePinInput('');
      setRemovePinError('');
      setPinError('');
    } else {
      setRemovePinError('Incorrect PIN. Cannot remove lock.');
    }
  };

  // ------------------------------------------------------------------
  // Scanning
  // ------------------------------------------------------------------

  const finishScan = async (
    vault: Vault,
    files: any[],
    subfolders: string[],
    isNew: boolean
  ) => {
    setIsProcessingFiles(true);
    setProcessingStatus(`Indexing ${files.length} media files across ${subfolders.length} subfolders. Computing hashes...`);
    const newItems = await convertDiscoveredFilesToItems(
      files,
      vault,
      images,
      (idx, total, fileName, isCached) => {
        setProcessingStatus(
          isCached
            ? `Cached item ${idx} of ${total} (${fileName || 'item'})...`
            : `Hashing item ${idx} of ${total} (${total ? Math.round((idx / total) * 100) : 0}%)...`
        );
      }
    );

    const updatedSubfolders = Array.from(new Set([...vault.subfolders, ...subfolders]));
    let updatedVault: Vault = {
      ...vault,
      subfolders: updatedSubfolders,
      lastSynced: Date.now(),
      itemCount: newItems.length,
    };

    if (isNew && newVaultLockEnabled && newVaultPin.trim()) {
      try {
        updatedVault = await setVaultPin(updatedVault, newVaultPin.trim(), newVaultPinHint);
        // Created in secure private/locked state by default
      } catch (err: any) {
        console.error('Failed to lock new vault:', err);
      }
      setNewVaultLockEnabled(false);
      setNewVaultPin('');
      setNewVaultPinConfirm('');
      setNewVaultPinHint('');
    }

    if (isNew) {
      onSaveVaults([...vaults, updatedVault]);
      setSelectedVaultId(updatedVault.id);
    } else {
      onSaveVaults(vaults.map((v) => (v.id === vault.id ? updatedVault : v)));
    }
    onAddImages(newItems);
    setIsProcessingFiles(false);
    setScanProgress(null);
  };

  const handleSmartRescan = async (targetVault?: Vault) => {
    const vault = targetVault || selectedVault;
    if (!vault) return;

    if (typeof onRescanVault === 'function') {
      await onRescanVault(vault.id);
      return;
    }

    // Fallback to browser file system picker if onRescanVault is not available
    await handleScanWithFileSystemApi(vault);
  };

  const handleScanWithFileSystemApi = async (targetVault?: Vault) => {
    if (!('showDirectoryPicker' in window)) {
      folderInputRef.current?.click();
      return;
    }
    let dirHandle: any = null;
    try {
      dirHandle = await (window as any).showDirectoryPicker({ mode: 'read' });
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.error('Directory picker error:', err);
      }
      return;
    }

    setScanProgress({
      currentPath: dirHandle.name,
      filesFound: 0,
      subfoldersFound: 0,
      isScanning: true,
    });

    const { files, subfolders } = await scanDirectoryHandleRecursively(
      dirHandle,
      '',
      (prog) => setScanProgress(prog)
    );

    if (targetVault) {
      // Rescan an existing vault: replace the first path? No — add as new path if missing, then merge.
      await finishScan(targetVault, files, subfolders, false);
    } else {
      const name = newVaultName.trim() || dirHandle.name;
      const vault = createVault(name, [`/${dirHandle.name}`], {
        description: newVaultDescValue(),
      });
      await finishScan(vault, files, subfolders, true);
      setIsAddingVault(false);
      setNewVaultName('');
      setNewVaultPath('');
    }
  };

  const newVaultDescValue = () => 'Indexed from local directory scan';

  const handleNativeFolderSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const fileList = e.target.files;
    const { files, subfolders } = parseRecursiveFileList(fileList);

    const firstRel = (fileList[0] as any)?.webkitRelativePath || '';
    const rootDirName = firstRel.split('/')[0] || 'Imported_Vault';

    if (isAddingVault || !selectedVault) {
      const vault = createVault(
        newVaultName.trim() || rootDirName.replace(/[_-]/g, ' '),
        [normalizeHomePath(newVaultPath.trim()) || `/${rootDirName}`],
        {}
      );
      setIsProcessingFiles(true);
      setProcessingStatus(`Indexing ${files.length} media files...`);
      await finishScan(vault, files, subfolders, true);
      setIsAddingVault(false);
      setNewVaultName('');
      setNewVaultPath('');
    } else {
      await finishScan(selectedVault, files, subfolders, false);
    }
    e.target.value = '';
  };

  const handleAddNewVaultPath = () => {
    const p = normalizeHomePath(newVaultPath);
    if (!p) return;
    if (!isValidVaultPath(p)) {
      setPathError('Path must be absolute (start with / or ~/).');
      return;
    }
    if (newVaultPaths.includes(p)) {
      setPathError('Path already added to this vault.');
      return;
    }
    setPathError('');
    setNewVaultPaths((prev) => [...prev, p]);
    setNewVaultPath('');
  };

  const handleRemoveNewVaultPath = (p: string) => {
    setNewVaultPaths((prev) => prev.filter((x) => x !== p));
  };

  const handleCreatePathOnlyVault = async () => {
    const currentPath = normalizeHomePath(newVaultPath);
    const combinedPaths = Array.from(
      new Set([...newVaultPaths, ...(currentPath && isValidVaultPath(currentPath) ? [currentPath] : [])])
    );
    if (combinedPaths.length === 0) {
      setPathError('A vault cannot be created without at least one folder path.');
      return;
    }

    // Duplicate check: check if any existing vault already contains these paths or has this exact name
    const existingVault = displayVaults.find((v) =>
      (v.folderPaths || []).some((vp) =>
        combinedPaths.some((cp) => cp.toLowerCase() === vp.toLowerCase())
      ) ||
      (newVaultName.trim() && v.name && v.name.trim().toLowerCase() === newVaultName.trim().toLowerCase())
    );

    if (existingVault) {
      setPathError(`A vault matching this folder or name already exists: "${existingVault.name}".`);
      setSelectedVaultId(existingVault.id);
      return;
    }

    if (newVaultLockEnabled) {
      if (!newVaultPin.trim()) {
        setPathError('PIN cannot be empty when vault lock is enabled.');
        return;
      }
      if (newVaultPin.trim() !== newVaultPinConfirm.trim()) {
        setPathError('PIN and confirmation PIN do not match.');
        return;
      }
    }
    setPathError('');
    try {
      const defaultName = combinedPaths[0].split('/').filter(Boolean).pop() || 'Vault';
      let vault = createVault(newVaultName.trim() || defaultName, combinedPaths, {});
      const isLockedVault = Boolean(newVaultLockEnabled && newVaultPin.trim());
      if (isLockedVault) {
        vault = await setVaultPin(vault, newVaultPin.trim(), newVaultPinHint);
        // Created in secure private/locked state by default
      }
      onSaveVaults([...vaults, vault]);
      setSelectedVaultId(vault.id);
      setIsAddingVault(false);
      setNewVaultName('');
      setNewVaultPath('');
      setNewVaultPaths([]);
      setNewVaultLockEnabled(false);
      setNewVaultPin('');
      setNewVaultPinConfirm('');
      setNewVaultPinHint('');
      if (!isLockedVault) {
        await handleSmartRescan(vault);
      }
    } catch (err: any) {
      setPathError(err.message || 'Could not create vault.');
    }
  };

  const handleDeleteVault = (id: string) => {
    if (vaults.length <= 1) return;
    if (!window.confirm('Remove this vault? Indexed images from it stay in the library until deleted.')) return;
    const nextVaults = vaults.filter((v) => v.id !== id);
    onSaveVaults(nextVaults);
    if (activeVaultId === id) onSelectActiveVault(nextVaults[0]?.id || null);
    if (selectedVaultId === id) setSelectedVaultId(nextVaults[0]?.id || '');
  };

  // ------------------------------------------------------------------
  // Render helpers & Vault Lock management
  // ------------------------------------------------------------------

  const isUnlocked = (v: Vault) =>
    !isVaultLocked(v) ||
    Boolean(vaultUnlockState?.[v.id]) ||
    sessionStorage.getItem(`vf_unlock_${v.id}`) === v.pin;

  const handleLockVault = (vaultId: string) => {
    try {
      sessionStorage.removeItem(`vf_unlock_${vaultId}`);
    } catch {}
    onLockVault?.(vaultId);
    if (activeVaultId === vaultId) {
      const fallback = displayVaults.find((v) => v.id !== vaultId && isUnlocked(v));
      onSelectActiveVault(fallback ? fallback.id : null);
    }
  };

  const renderTreeNode = (node: FolderTreeNode, depth = 0) => {
    const isExpanded = expandedPaths.has(node.path);
    const hasChildren = node.children.length > 0;
    return (
      <div className="flex flex-col">
        <div
          onClick={() => hasChildren && toggleExpand(node.path)}
          style={{ paddingLeft: `${depth * 14 + 8}px` }}
          className={`flex items-center justify-between py-1.5 pr-3 text-xs rounded-lg cursor-pointer transition-colors ${
            hasChildren ? 'hover:bg-zinc-800/80 text-zinc-300' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {hasChildren ? (
              isExpanded ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-400" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            ) : (
              <span className="w-3.5 shrink-0" />
            )}
            <Folder className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span className="truncate font-medium">{node.name}</span>
          </div>
          <span className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
            {node.imageCount} items
          </span>
        </div>
        {hasChildren && isExpanded && node.children.map((c) => renderTreeNode(c, depth + 1))}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md animate-in fade-in duration-150">
      <input
        ref={folderInputRef}
        type="file"
        multiple
        // @ts-ignore
        webkitdirectory=""
        directory=""
        className="hidden"
        onChange={handleNativeFolderSelected}
      />

      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-2 text-amber-400">
              <HardDrive className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Vault System</h2>
              <p className="text-xs text-zinc-400">
                Vaults scan media recursively from one or more folder paths.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scanning overlay (synced with background taskManager) */}
        {(activeVaultScan || anyScanTask || scanProgress || isProcessingFiles) && (() => {
          const t = activeVaultScan || anyScanTask;
          return (
            <div className="flex flex-col gap-2 border-b border-amber-500/30 bg-amber-950/40 px-6 py-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 font-semibold text-amber-300">
                  <RefreshCw className={`h-4 w-4 text-amber-400 ${t?.status === 'running' || !t ? 'animate-spin' : ''}`} />
                  <span>{t ? t.title : (isProcessingFiles ? 'Indexing & Computing Hashes' : 'Scanning recursively...')}</span>
                  {t && (
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-mono text-amber-300 border border-amber-500/30">
                      {t.status === 'paused' ? 'PAUSED' : 'BACKGROUND SCAN'}
                    </span>
                  )}
                </span>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-zinc-300">
                    {t ? (t.total && t.total > 0 ? `${t.current || 0} / ${t.total} (${t.progress}%)` : 'Scanning...') : `${scanProgress?.filesFound || 0} files`}
                  </span>
                  {t && (
                    <div className="flex items-center gap-1.5">
                      {t.status === 'running' ? (
                        <button
                          type="button"
                          onClick={() => taskManager.pause(t.id)}
                          className="flex items-center gap-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 px-2 py-0.5 text-[10px] font-medium"
                          title="Pause scan"
                        >
                          <Pause className="h-3 w-3" /> Pause
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => taskManager.resume(t.id)}
                          className="flex items-center gap-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-medium"
                          title="Resume scan"
                        >
                          <Play className="h-3 w-3" /> Resume
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => taskManager.stop(t.id)}
                        className="flex items-center gap-1 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 px-2 py-0.5 text-[10px] font-medium"
                        title="Stop scan"
                      >
                        <Square className="h-2.5 w-2.5" /> Stop
                      </button>
                    </div>
                  )}
                </div>
              </div>
              {t && t.total && t.total > 0 && (
                <div className="w-full bg-zinc-800 rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-amber-400 h-1.5 rounded-full transition-all duration-200"
                    style={{ width: `${t.progress}%` }}
                  />
                </div>
              )}
              <p className="truncate font-mono text-[11px] text-zinc-400">
                {t?.statusText || processingStatus || `Current: ${scanProgress?.currentPath}`}
              </p>
            </div>
          );
        })()}

        <div className="flex flex-1 overflow-hidden">
          {/* Left: vault list */}
          <div className="flex w-80 flex-col justify-between overflow-y-auto border-r border-zinc-800 bg-zinc-900/30 p-4">
            <div className="space-y-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Vaults ({displayVaults.length})
                </span>
                <button
                  type="button"
                  onClick={() => setIsAddingVault(true)}
                  className="flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/20 px-2 py-1 text-[11px] font-medium text-amber-300 transition-colors hover:bg-amber-500/30"
                >
                  <FolderPlus className="h-3 w-3" />
                  Add
                </button>
              </div>

              {displayVaults.map((vault) => {
                const isSelected = vault.id === selectedVaultId;
                const isActive = vault.id === activeVaultId;
                const locked = !isUnlocked(vault);
                return (
                  <div
                    key={vault.id}
                    onClick={() => {
                      setSelectedVaultId(vault.id);
                      setIsAddingVault(false);
                      setPathError('');
                      setPinError('');
                    }}
                    className={`group relative cursor-pointer rounded-xl border p-3 transition-all ${
                      isSelected
                        ? 'border-amber-500/80 bg-amber-500/10 shadow-sm'
                        : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700'
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      {locked ? (
                        <h4 className="max-w-[170px] truncate text-xs font-semibold text-zinc-400 flex items-center gap-1.5">
                          <Lock className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                          <span className="filter blur-[6px] select-none font-mono">••••••••</span>
                        </h4>
                      ) : (
                        <h4 className="max-w-[170px] truncate text-xs font-semibold text-white" title={vault.name}>
                          {vault.name}
                        </h4>
                      )}
                      <div className="flex items-center gap-1.5">
                        {/* Background Scanning Status Badge */}
                        {(() => {
                          const vScan = scanTasks.find((t) => t.id === `scan-${vault.id}`);
                          if (!vScan) return null;
                          if (vScan.status === 'running') {
                            return (
                              <span className="flex items-center gap-1 rounded bg-cyan-950/80 text-cyan-300 border border-cyan-500/30 px-1.5 py-0.5 text-[9px] font-mono font-semibold animate-pulse">
                                <RefreshCw className="h-2.5 w-2.5 animate-spin text-cyan-400" />
                                {vScan.progress}%
                              </span>
                            );
                          }
                          if (vScan.status === 'paused') {
                            return (
                              <span className="flex items-center gap-1 rounded bg-amber-950/80 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 text-[9px] font-mono font-semibold">
                                <Pause className="h-2.5 w-2.5 text-amber-400" /> PAUSED
                              </span>
                            );
                          }
                          return null;
                        })()}

                        {/* Security Status Badge: LOCKED vs UNLOCKED vs STANDARD */}
                        {isVaultLocked(vault) ? (
                          locked ? (
                            <span className="flex items-center gap-1 rounded bg-rose-950/70 text-rose-300 border border-rose-500/30 px-1.5 py-0.5 text-[9px] font-mono font-semibold">
                              <Lock className="h-2.5 w-2.5 text-rose-400" /> LOCKED
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-mono font-semibold">
                              <Unlock className="h-2.5 w-2.5 text-emerald-400" /> UNLOCKED
                            </span>
                          )
                        ) : (
                          <span className="rounded bg-zinc-800 text-zinc-400 px-1.5 py-0.5 text-[9px] font-mono">
                            STANDARD
                          </span>
                        )}

                        {/* Active Vault Badge / Action */}
                        {isActive ? (
                          <span className="flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                            <Check className="h-2.5 w-2.5" />
                            ACTIVE
                          </span>
                        ) : !locked ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectActiveVault(vault.id);
                            }}
                            className="rounded bg-zinc-800 hover:bg-sky-600 hover:text-white px-2 py-0.5 text-[9px] font-semibold text-zinc-300 border border-zinc-700 transition-colors"
                            title="Set as the active vault for the app"
                          >
                            Set Active
                          </button>
                        ) : null}
                      </div>
                    </div>
                    {locked ? (
                      <p className="mb-2 truncate font-mono text-[11px] text-zinc-500 filter blur-[6px] select-none">
                        📁 ••••••••••••••••••••
                      </p>
                    ) : (
                      <p className="mb-2 truncate font-mono text-[11px] text-zinc-400" title={vault.folderPaths.join(', ')}>
                        📁 {vault.folderPaths.length === 1 ? vault.folderPaths[0] : `${vault.folderPaths.length} paths`}
                      </p>
                    )}
                    <div className="flex items-center justify-between text-[10px] text-zinc-500">
                      {locked ? (
                        <span className="text-rose-400/80 font-medium italic">🔒 Protected content</span>
                      ) : (
                        <>
                          <span>{vault.subfolders.length} subfolders</span>
                          <span>{images.filter((img) => img.vaultId === vault.id || !img.vaultId).length} assets</span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right column */}
          <div className="flex-1 overflow-y-auto p-6">
            {isAddingVault ? (
              <div className="mx-auto max-w-xl space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="flex items-center gap-2 text-base font-semibold text-white">
                      <FolderPlus className="h-4 w-4 text-amber-400" />
                      Create New Vault
                    </h3>
                    <p className="mt-1 text-xs text-zinc-400">
                      A vault must have at least one folder path. You can add multiple folder paths.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingVault(false);
                      setPathError('');
                      setNewVaultPaths([]);
                      setNewVaultPath('');
                    }}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-400 hover:text-white"
                  >
                    Cancel
                  </button>
                </div>

                <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/40 p-5">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-300">Vault Name (optional):</label>
                    <input
                      type="text"
                      value={newVaultName}
                      onChange={(e) => setNewVaultName(e.target.value)}
                      placeholder="e.g. My Pictures, Wallpapers, Renders"
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-300">
                      Add Folder Path(s) <span className="text-amber-400 font-semibold">*At least 1 required</span>:
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newVaultPath}
                        onChange={(e) => setNewVaultPath(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddNewVaultPath();
                          }
                        }}
                        placeholder="~/Pictures or /path/to/pictures"
                        className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 font-mono text-xs text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddNewVaultPath}
                        disabled={!newVaultPath.trim()}
                        className="flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/20 px-3 py-2 text-xs font-medium text-amber-300 transition-colors hover:bg-amber-500/30 disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Path
                      </button>
                    </div>
                  </div>

                  {/* Staged Paths */}
                  <div>
                    <span className="mb-2 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                      Staged Folder Paths ({newVaultPaths.length + (newVaultPath.trim() ? 1 : 0)}):
                    </span>
                    {newVaultPaths.length === 0 && !newVaultPath.trim() ? (
                      <div className="rounded-lg border border-dashed border-zinc-800 bg-zinc-900/30 p-3 text-center text-xs text-zinc-500">
                        No folder paths added yet. Enter a path above or pick a directory.
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {newVaultPaths.map((p, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/80 px-3 py-2 text-xs"
                          >
                            <span className="truncate font-mono text-zinc-300" title={p}>
                              📁 {p}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveNewVaultPath(p)}
                              className="text-zinc-500 hover:text-rose-400 p-1"
                              title="Remove path"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                        {newVaultPath.trim() && !newVaultPaths.includes(normalizeHomePath(newVaultPath)) && (
                          <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs">
                            <span className="truncate font-mono text-amber-300" title={newVaultPath}>
                              📁 {normalizeHomePath(newVaultPath)} (pending creation)
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* PIN Protection Toggle in Creation Form */}
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3.5 space-y-3">
                    <label className="flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={newVaultLockEnabled}
                        onChange={(e) => setNewVaultLockEnabled(e.target.checked)}
                        className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 text-amber-500 focus:ring-amber-500/30"
                      />
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                        <Lock className={`h-3.5 w-3.5 ${newVaultLockEnabled ? 'text-rose-400' : 'text-zinc-500'}`} />
                        <span>Protect this vault with a PIN lock</span>
                      </div>
                    </label>

                    {newVaultLockEnabled && (
                      <div className="space-y-3 pt-2.5 border-t border-zinc-800/80 animate-in fade-in duration-150">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                              Set PIN / Passphrase <span className="text-rose-400">*</span>
                            </label>
                            <div className="relative">
                              <input
                                type={newVaultPinShow ? 'text' : 'password'}
                                value={newVaultPin}
                                onChange={(e) => setNewVaultPin(e.target.value)}
                                placeholder="Enter PIN..."
                                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 pr-8 text-xs text-white placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => setNewVaultPinShow(!newVaultPinShow)}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white p-1"
                              >
                                {newVaultPinShow ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                            </div>
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                              Confirm PIN <span className="text-rose-400">*</span>
                            </label>
                            <input
                              type={newVaultPinShow ? 'text' : 'password'}
                              value={newVaultPinConfirm}
                              onChange={(e) => setNewVaultPinConfirm(e.target.value)}
                              placeholder="Confirm PIN..."
                              className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                            PIN Hint (optional)
                          </label>
                          <input
                            type="text"
                            value={newVaultPinHint}
                            onChange={(e) => setNewVaultPinHint(e.target.value)}
                            placeholder="e.g. Birthday, memory cue..."
                            className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-zinc-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {pathError && (
                    <p className="flex items-center gap-1.5 text-[11px] text-rose-400">
                      <AlertCircle className="h-3.5 w-3.5" /> {pathError}
                    </p>
                  )}

                  <div className="flex flex-col gap-3 border-t border-zinc-800 pt-3 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => {
                        handleScanWithFileSystemApi();
                      }}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-2.5 text-xs font-semibold text-zinc-200 transition-colors hover:bg-zinc-700"
                    >
                      <FolderInput className="h-4 w-4" />
                      Pick Directory (Browser)
                    </button>
                    <button
                      type="button"
                      onClick={handleCreatePathOnlyVault}
                      disabled={newVaultPaths.length === 0 && !newVaultPath.trim()}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-2.5 text-xs font-bold text-zinc-950 shadow-lg shadow-amber-500/20 transition-all hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <FolderPlus className="h-4 w-4" />
                      Create Vault & Rescan
                    </button>
                  </div>
                </div>
              </div>
            ) : selectedVault && !isUnlocked(selectedVault) ? (
              <div className="flex h-full min-h-[400px] flex-col items-center justify-center p-8 text-center max-w-md mx-auto space-y-4">
                <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-rose-400 shadow-lg shadow-rose-500/10">
                  <Lock className="h-9 w-9" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white flex items-center justify-center gap-2">
                    <span className="filter blur-[6px] select-none font-mono">••••••••</span>
                    <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-rose-950/70 text-rose-300 border border-rose-500/30 font-mono font-semibold flex items-center gap-1">
                      <Lock className="h-3 w-3 text-rose-400" /> LOCKED (PRIVATE)
                    </span>
                  </h3>
                  <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                    This vault is protected by a PIN lock. Enter the vault PIN to reveal its name, folder paths, structure, and media assets.
                  </p>
                  <div className="mt-2 text-[11px] text-rose-400/90 font-medium bg-rose-950/30 border border-rose-500/20 rounded-xl px-3 py-1.5 inline-block">
                    🔒 Vault cannot be activated until unlocked with PIN.
                  </div>
                  {selectedVault.pinHint && (
                    <p className="text-[11px] text-zinc-500 mt-2 font-mono">Hint: {selectedVault.pinHint}</p>
                  )}
                </div>

                <div className="w-full space-y-3 pt-2">
                  <div className="relative">
                    <input
                      type={showPin ? 'text' : 'password'}
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleUnlock()}
                      placeholder="Enter Vault PIN..."
                      autoFocus
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-center text-sm text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin(!showPin)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white p-1"
                    >
                      {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {pinError && (
                    <p className="text-xs text-rose-400 flex items-center justify-center gap-1 font-medium">
                      <AlertCircle className="h-3.5 w-3.5" />
                      {pinError}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={handleUnlock}
                    disabled={unlocking || !pinInput}
                    className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-2.5 text-xs font-bold text-zinc-950 hover:brightness-110 disabled:opacity-40 transition-all shadow-lg shadow-amber-500/20"
                  >
                    {unlocking ? 'Verifying PIN...' : 'Unlock Vault'}
                  </button>
                </div>
              </div>
            ) : selectedVault ? (
              <div className="space-y-6">
                {/* Vault info */}
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-bold text-white">{selectedVault.name}</h3>
                        {/* Security Status Badge */}
                        {isVaultLocked(selectedVault) ? (
                          <span className="flex items-center gap-1 rounded-full bg-emerald-950/80 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-mono font-semibold">
                            <Unlock className="h-3 w-3 text-emerald-400" /> UNLOCKED (SESSION)
                          </span>
                        ) : (
                          <span className="rounded-full bg-zinc-800 text-zinc-400 px-2 py-0.5 text-[10px] font-mono">
                            STANDARD VAULT
                          </span>
                        )}

                        {/* Active Vault Badge / Activation Button */}
                        {selectedVault.id === activeVaultId ? (
                          <span className="flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/20 px-2.5 py-1 text-xs font-bold text-emerald-300">
                            <Check className="h-3.5 w-3.5" /> Active Vault
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectActiveVault(selectedVault.id)}
                            className="flex items-center gap-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-bold px-3 py-1 text-xs shadow-md shadow-sky-500/20 transition-all"
                            title="Set as the active vault for the app"
                          >
                            <Check className="h-3.5 w-3.5" /> Set as Active Vault
                          </button>
                        )}
                      </div>
                      <p className="mt-1 font-mono text-xs text-amber-400/90">
                        {selectedVault.folderPaths.length} folder path{selectedVault.folderPaths.length > 1 ? 's' : ''} · synced{' '}
                        {selectedVault.lastSynced ? new Date(selectedVault.lastSynced).toLocaleString() : 'never'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {/* Lock Now button for private unlocked vaults */}
                      {isVaultLocked(selectedVault) && (
                        <button
                          type="button"
                          onClick={() => handleLockVault(selectedVault.id)}
                          className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-300 transition-colors"
                          title="Lock this vault immediately"
                        >
                          <Lock className="h-3.5 w-3.5 text-rose-400" />
                          Lock Now
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleSmartRescan(selectedVault)}
                        disabled={isSelectedVaultScanning}
                        className="flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 transition-colors hover:bg-amber-500/20 disabled:opacity-50"
                        title="Rescan for the latest changes (runs in background)"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${isSelectedVaultScanning ? 'animate-spin' : ''}`} />
                        {isSelectedVaultScanning ? 'Scanning in Background...' : 'Rescan / Sync'}
                      </button>
                      <button
                        type="button"
                        onClick={() => folderInputRef.current?.click()}
                        className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-zinc-700"
                        title="Pick one of the vault's folders via the folder picker"
                      >
                        <FolderInput className="h-3.5 w-3.5" />
                        Pick Folder
                      </button>
                      {displayVaults.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteVault(selectedVault.id)}
                          className="rounded-lg p-2 text-zinc-500 transition-colors hover:bg-rose-500/20 hover:text-rose-400"
                          title="Remove vault"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Folder paths list */}
                  <div className="mt-4">
                    <h4 className="mb-2 flex items-center gap-2 text-xs font-semibold text-zinc-300">
                      <Folder className="h-3.5 w-3.5 text-amber-400" />
                      Folder Paths ({selectedVault.folderPaths.length})
                    </h4>
                    <div className="space-y-1.5">
                      {selectedVault.folderPaths.map((p) => (
                        <div key={p} className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2">
                          <span className="truncate font-mono text-xs text-zinc-300" title={p}>
                            {p}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemovePath(p)}
                            disabled={selectedVault.folderPaths.length <= 1}
                            className="text-zinc-500 transition-colors hover:text-rose-400 disabled:opacity-30"
                            title={selectedVault.folderPaths.length <= 1 ? 'A vault cannot have 0 paths' : 'Remove path'}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 flex gap-2">
                      <input
                        type="text"
                        value={newPathInput}
                        onChange={(e) => setNewPathInput(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleAddPath()}
                        placeholder="Add another folder path (absolute, ~/ expands to home)…"
                        className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddPath}
                        className="flex items-center gap-1 rounded-lg bg-amber-500/20 px-3 py-1.5 text-xs font-medium text-amber-300 transition-colors hover:bg-amber-500/30"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Path
                      </button>
                    </div>
                    {pathError && (
                      <p className="mt-1 flex items-center gap-1.5 text-[11px] text-rose-400">
                        <AlertCircle className="h-3.5 w-3.5" /> {pathError}
                      </p>
                    )}
                  </div>

                  {/* PIN lock section */}
                  <div className="mt-4 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4">
                    <div className="flex items-center justify-between">
                      <h4 className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
                        {isVaultLocked(selectedVault) ? (
                          <Lock className="h-3.5 w-3.5 text-rose-400" />
                        ) : (
                          <Unlock className="h-3.5 w-3.5 text-emerald-400" />
                        )}
                        {isVaultLocked(selectedVault) ? 'Vault is PIN-locked' : 'Lock this vault (optional)'}
                      </h4>
                      {selectedVault.pinHint && isVaultLocked(selectedVault) && (
                        <span className="text-[10px] text-zinc-500">Hint: {selectedVault.pinHint}</span>
                      )}
                    </div>
                    {isVaultLocked(selectedVault) ? (
                      <>
                        <div className="mt-2 flex gap-2">
                          <input
                            type={showPin ? 'text' : 'password'}
                            value={pinInput}
                            onChange={(e) => setPinInput(e.target.value)}
                            placeholder="Enter PIN to unlock"
                            className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
                          />
                          <button type="button" onClick={() => setShowPin(!showPin)} className="rounded-lg p-2 text-zinc-500 hover:text-white" title="Show / hide">
                            {showPin ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={handleUnlock}
                            disabled={unlocking || !pinInput}
                            className="flex items-center gap-1 rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-40"
                          >
                            <KeyRound className="h-3.5 w-3.5" /> Unlock
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIsRemovingPin(!isRemovingPin);
                              setRemovePinInput('');
                              setRemovePinError('');
                            }}
                            className="rounded-lg px-3 py-1.5 text-xs text-zinc-400 hover:bg-rose-500/20 hover:text-rose-300 transition-colors"
                          >
                            {isRemovingPin ? 'Cancel' : 'Remove PIN'}
                          </button>
                        </div>

                        {isRemovingPin && (
                          <div className="mt-3 p-3 rounded-xl border border-rose-500/30 bg-rose-950/20 space-y-2 animate-in fade-in duration-150">
                            <p className="text-xs font-semibold text-rose-300 flex items-center gap-1.5">
                              <Lock className="h-3.5 w-3.5" />
                              Enter Current PIN to Remove Lock
                            </p>
                            <div className="flex gap-2">
                              <input
                                type="password"
                                value={removePinInput}
                                onChange={(e) => setRemovePinInput(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleConfirmRemovePin()}
                                placeholder="Enter current PIN..."
                                autoFocus
                                className="flex-1 rounded-lg border border-rose-500/50 bg-zinc-900 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={handleConfirmRemovePin}
                                disabled={isVerifyingRemovePin || !removePinInput.trim()}
                                className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-40 transition-colors shadow-sm"
                              >
                                {isVerifyingRemovePin ? 'Verifying...' : 'Verify & Remove'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setIsRemovingPin(false);
                                  setRemovePinInput('');
                                  setRemovePinError('');
                                }}
                                className="rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-xs text-zinc-400 hover:text-white"
                              >
                                Cancel
                              </button>
                            </div>
                            {removePinError && (
                              <p className="text-[11px] text-rose-400 flex items-center gap-1">
                                <AlertCircle className="h-3 w-3" />
                                {removePinError}
                              </p>
                            )}
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="mt-2 flex gap-2">
                        <input
                          type={showPin ? 'text' : 'password'}
                          value={pinInput}
                          onChange={(e) => setPinInput(e.target.value)}
                          placeholder="Set a PIN or passphrase"
                          className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={pinHint}
                          onChange={(e) => setPinHint(e.target.value)}
                          placeholder="Hint (optional)"
                          className="w-40 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
                        />
                        <button type="button" onClick={() => setShowPin(!showPin)} className="rounded-lg p-2 text-zinc-500 hover:text-white" title="Show / hide">
                          {showPin ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={handleSetPin}
                          disabled={!pinInput.trim()}
                          className="flex items-center gap-1 rounded-lg bg-rose-500/20 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/30 disabled:opacity-40"
                        >
                          <Lock className="h-3.5 w-3.5" /> Lock
                        </button>
                      </div>
                    )}
                    {pinError && (
                      <p className="mt-1 flex items-center gap-1.5 text-[11px] text-rose-400">
                        <AlertCircle className="h-3.5 w-3.5" /> {pinError}
                      </p>
                    )}
                  </div>
                </div>

                {/* Subfolder tree */}
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
                      <FolderTree className="h-4 w-4 text-amber-400" />
                      Folder Hierarchy
                    </h4>
                    <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-0.5">
                      <button
                        type="button"
                        onClick={() => setSideView('tree')}
                        className={`flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium ${sideView === 'tree' ? 'bg-zinc-800 text-white' : 'text-zinc-500 hover:text-zinc-300'}`}
                        title="Tree view"
                      >
                        <FolderTree className="h-3 w-3" /> Tree
                      </button>
                      <button
                        type="button"
                        onClick={() => setSideView('list')}
                        className={`flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium ${sideView === 'list' ? 'bg-zinc-800 text-white' : 'text-zinc-500 hover:text-zinc-300'}`}
                        title="List view"
                      >
                        <List className="h-3 w-3" /> List
                      </button>
                    </div>
                  </div>

                  <div className="max-h-96 overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4">
                    {folderTree.length === 0 ? (
                      <div className="p-8 text-center text-xs text-zinc-500">
                        No subfolders discovered yet. Click "Rescan / Sync" to scan the vault paths.
                      </div>
                    ) : sideView === 'tree' ? (
                      <div className="space-y-0.5">{folderTree.map((node) => renderTreeNode(node))}</div>
                    ) : (
                      <div className="space-y-0.5">
                        {flatFolders.map(({ node, depth }) => (
                          <div
                            key={node.path}
                            style={{ paddingLeft: `${depth * 14 + 8}px` }}
                            className="flex items-center justify-between rounded-lg px-2 py-1 text-xs text-zinc-300 hover:bg-zinc-900"
                          >
                            <span className="truncate font-mono">{node.path}</span>
                            <span className="font-mono text-[10px] text-zinc-500">{node.imageCount}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-zinc-800 bg-zinc-950 px-6 py-4">
          <div className="text-xs text-zinc-400 space-y-0.5">
            <div>
              Active Vault:{' '}
              {activeVaultId ? (
                (() => {
                  const currentActive = displayVaults.find((x) => x.id === activeVaultId);
                  if (!currentActive) return <span>None</span>;
                  if (!isUnlocked(currentActive)) {
                    return (
                      <span className="font-semibold text-rose-400 font-mono">
                        <span className="filter blur-[6px] select-none">••••••••</span> (🔒 Locked)
                      </span>
                    );
                  }
                  return (
                    <span className="font-semibold text-white">
                      {currentActive.name}{' '}
                      <span className="text-zinc-500 font-mono text-[11px]">({currentActive.folderPaths[0]})</span>
                    </span>
                  );
                })()
              ) : (
                <span className="text-zinc-500 font-mono">No Vault Active</span>
              )}
            </div>
            <div className="text-[11px] text-zinc-500">
              Selected Inspector:{' '}
              {selectedVault ? (
                !isUnlocked(selectedVault) ? (
                  <span className="text-rose-400 font-mono">
                    <span className="filter blur-[6px] select-none">••••••••</span> (🔒 Locked — enter PIN to inspect)
                  </span>
                ) : (
                  <span className="text-zinc-300 font-medium">{selectedVault.name}</span>
                )
              ) : (
                'None'
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-zinc-800 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-zinc-700"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
