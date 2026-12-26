import React, { useState, useEffect, useRef } from 'react';
import { X, FolderPlus, Edit3, Move, Folder, Check } from 'lucide-react';
import { ImageItem } from '../types';

export type FileManagerModalMode =
  | { type: 'renameFile'; item: ImageItem }
  | { type: 'renameFolder'; folderPath: string }
  | { type: 'createFolder'; parentPath: string; folderName?: string }
  | { type: 'moveFiles'; items: ImageItem[]; availableFolders: string[] }
  | { type: 'moveFolder'; folderPath: string; availableFolders: string[] };

interface FileManagerModalProps {
  mode: FileManagerModalMode;
  onClose: () => void;
  onRenameFile: (item: ImageItem, newName: string) => Promise<void>;
  onRenameFolder: (oldFolderPath: string, newFolderName: string) => Promise<void>;
  onCreateFolder: (parentPath: string, folderName: string) => Promise<void>;
  onMoveFiles: (items: ImageItem[], destinationFolder: string) => Promise<void>;
  onMoveFolder: (folderPath: string, destinationFolder: string) => Promise<void>;
}

export const FileManagerModal: React.FC<FileManagerModalProps> = ({
  mode,
  onClose,
  onRenameFile,
  onRenameFolder,
  onCreateFolder,
  onMoveFiles,
  onMoveFolder,
}) => {
  const [inputValue, setInputValue] = useState('');
  const [selectedFolder, setSelectedFolder] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (mode.type === 'renameFile') {
      setInputValue(mode.item.name);
    } else if (mode.type === 'renameFolder') {
      const parts = mode.folderPath.split(/[/\\]/);
      setInputValue(parts[parts.length - 1] || mode.folderPath);
    } else if (mode.type === 'createFolder') {
      setInputValue('');
    } else if (mode.type === 'moveFiles' || mode.type === 'moveFolder') {
      const folders = mode.availableFolders || [];
      setSelectedFolder(folders[0] || 'Root');
    }

    setTimeout(() => {
      inputRef.current?.focus();
      if (mode.type === 'renameFile') {
        const dotIdx = mode.item.name.lastIndexOf('.');
        if (dotIdx > 0) {
          inputRef.current?.setSelectionRange(0, dotIdx);
        } else {
          inputRef.current?.select();
        }
      } else {
        inputRef.current?.select();
      }
    }, 50);
  }, [mode]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSubmitting) return;

    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      if (mode.type === 'renameFile') {
        const trimmed = inputValue.trim();
        if (!trimmed) throw new Error('File name cannot be empty');
        await onRenameFile(mode.item, trimmed);
      } else if (mode.type === 'renameFolder') {
        const trimmed = inputValue.trim();
        if (!trimmed) throw new Error('Folder name cannot be empty');
        await onRenameFolder(mode.folderPath, trimmed);
      } else if (mode.type === 'createFolder') {
        const trimmed = inputValue.trim();
        if (!trimmed) throw new Error('Folder name cannot be empty');
        await onCreateFolder(mode.parentPath, trimmed);
      } else if (mode.type === 'moveFiles') {
        const target = selectedFolder || inputValue.trim();
        if (!target) throw new Error('Please select or specify a destination folder');
        await onMoveFiles(mode.items, target);
      } else if (mode.type === 'moveFolder') {
        const target = selectedFolder || inputValue.trim();
        if (!target) throw new Error('Please select or specify a destination folder');
        await onMoveFolder(mode.folderPath, target);
      }
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Action failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl text-zinc-200"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800/80 pb-3">
          <div className="flex items-center gap-2">
            {mode.type === 'renameFile' || mode.type === 'renameFolder' ? (
              <Edit3 className="h-5 w-5 text-sky-400" />
            ) : mode.type === 'createFolder' ? (
              <FolderPlus className="h-5 w-5 text-emerald-400" />
            ) : (
              <Move className="h-5 w-5 text-amber-400" />
            )}
            <h2 className="text-base font-semibold text-white">
              {mode.type === 'renameFile' && 'Rename File'}
              {mode.type === 'renameFolder' && 'Rename Folder'}
              {mode.type === 'createFolder' && 'Create New Folder'}
              {mode.type === 'moveFiles' && `Move ${mode.items.length} Item(s)`}
              {mode.type === 'moveFolder' && 'Move Folder'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Error message */}
        {errorMsg && (
          <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-950/40 px-3.5 py-2 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Content Body */}
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {(mode.type === 'renameFile' || mode.type === 'renameFolder' || mode.type === 'createFolder') && (
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                {mode.type === 'createFolder' ? 'Folder Name:' : 'New Name:'}
              </label>
              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Enter name..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-sm text-white placeholder-zinc-500 focus:border-sky-500 focus:outline-none"
              />
              {mode.type === 'createFolder' && (
                <p className="mt-1.5 text-[11px] text-zinc-500 font-mono truncate">
                  Parent: {mode.parentPath || 'Vault Root'}
                </p>
              )}
            </div>
          )}

          {(mode.type === 'moveFiles' || mode.type === 'moveFolder') && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Select Destination Folder:
                </label>
                <div className="max-h-48 overflow-y-auto space-y-1 rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-2 scrollbar-thin">
                  {(mode.availableFolders || []).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => {
                        setSelectedFolder(f);
                        setInputValue('');
                      }}
                      className={`flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-left transition-colors ${
                        selectedFolder === f
                          ? 'bg-sky-500/20 text-sky-300 font-semibold'
                          : 'text-zinc-300 hover:bg-zinc-850 hover:text-white'
                      }`}
                    >
                      <Folder className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">{f}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Or specify a new subfolder name:
                </label>
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => {
                    setInputValue(e.target.value);
                    if (e.target.value) setSelectedFolder('');
                  }}
                  placeholder="e.g. Wallpapers/Nature"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-800/80">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-850 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white shadow-md hover:bg-sky-500 transition-all disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{isSubmitting ? 'Working...' : 'Apply & Save'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
