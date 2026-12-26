import React, { useRef, useState, useEffect } from 'react';
import { 
  Settings, 
  PanelLeftOpen,
  PanelLeftClose,
  Activity,
  RefreshCw,
  Pause,
  PlaySquare
} from 'lucide-react';
import { SortField, SortOrder, NavbarButtonsConfig, ViewerResumeSession } from '../types';
import { TaskCenterPopover } from './TaskCenterPopover';
import { useTaskManagerTasks } from '../utils/taskManager';

interface NavbarProps {
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  sortField?: SortField;
  sortOrder?: SortOrder;
  onSortChange?: (field: SortField, order: SortOrder) => void;
  onOpenVaultManager: () => void;
  onOpenGalleryDl: () => void;
  onOpenDuplicates: () => void;
  onOpenSettings: () => void;
  onUploadFiles: (files: FileList) => void;
  onUploadFolder: (files: FileList) => void;
  onToggleSidebarMobile?: () => void;
  onToggleSidebar?: () => void;
  isSidebarCollapsed?: boolean;
  totalImages: number;
  activeVaultName?: string;
  navbarButtons?: NavbarButtonsConfig;
  resumeSession?: ViewerResumeSession | null;
  onResumeViewer?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  searchQuery,
  onSearchChange,
  sortField,
  sortOrder,
  onSortChange,
  onOpenVaultManager,
  onOpenGalleryDl,
  onOpenDuplicates,
  onOpenSettings,
  onUploadFiles,
  onUploadFolder,
  onToggleSidebarMobile,
  onToggleSidebar = onToggleSidebarMobile,
  isSidebarCollapsed = false,
  totalImages,
  activeVaultName,
  navbarButtons,
  resumeSession,
  onResumeViewer,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const tasks = useTaskManagerTasks();
  const [isTaskCenterOpen, setIsTaskCenterOpen] = useState(false);

  const runningTasks = tasks.filter((t) => t.status === 'running');
  const pausedTasks = tasks.filter((t) => t.status === 'paused');
  const avgProgress = runningTasks.length > 0
    ? Math.round(runningTasks.reduce((acc, t) => acc + t.progress, 0) / runningTasks.length)
    : 0;

  return (
    <header className="sticky top-0 z-[45] flex h-12 w-full items-center justify-between border-b border-zinc-800 bg-zinc-950/95 px-3 text-xs backdrop-blur-md">
      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.jpg,.jpeg,.png,.gif,.webp,.svg,.bmp,.avif,.ico,.tiff"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadFiles(e.target.files);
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
            onUploadFolder(e.target.files);
          }
        }}
      />

      {/* Left: Mobile Toggle & Brand */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-white transition-colors"
          title={isSidebarCollapsed ? 'Expand sidebar (Ctrl+B)' : 'Collapse sidebar (Ctrl+B)'}
        >
          {isSidebarCollapsed ? (
            <PanelLeftOpen className="h-4 w-4 text-sky-400" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>

        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-indigo-600 text-white font-bold text-xs shadow-md shadow-sky-500/20">
            VF
          </div>
          <div className="flex flex-col">
            <span className="font-bold text-sm tracking-tight text-white leading-none">
              VisionFlow
            </span>
            <span className="text-[10px] text-zinc-500 leading-tight hidden sm:inline">
              {totalImages} local assets • Offline
            </span>
          </div>
        </div>
      </div>

      {/* Right: Actions Cluster & Window Indicators */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        {/* Continue / Resume Viewer Button (Vault-Specific) */}
        <button
          type="button"
          onClick={() => {
            if (resumeSession && onResumeViewer) {
              onResumeViewer();
            }
          }}
          disabled={!resumeSession}
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
            resumeSession
              ? 'bg-sky-950/60 border border-sky-500/50 text-sky-300 hover:bg-sky-900/60 hover:text-white shadow-xs cursor-pointer active:scale-95'
              : 'bg-zinc-900/40 border border-zinc-800/40 text-zinc-600 cursor-not-allowed opacity-50'
          }`}
          title={
            resumeSession
              ? `Continue viewer where you left off: ${resumeSession.imageName || 'image'}${
                  resumeSession.searchQuery ? ` [Query: "${resumeSession.searchQuery}"]` : ''
                }`
              : 'No previous viewer session for this vault'
          }
        >
          <PlaySquare className={`h-3.5 w-3.5 ${resumeSession ? 'text-sky-400' : 'text-zinc-600'}`} />
          <span className="font-semibold hidden sm:inline">Continue</span>
          {resumeSession?.imageName && (
            <span className="max-w-[80px] lg:max-w-[110px] truncate text-[10px] text-zinc-400 font-mono hidden lg:inline">
              {resumeSession.imageName}
            </span>
          )}
        </button>

        {/* Task Activity & Management Center Trigger */}
        <div className="relative">
          <button
            type="button"
            data-task-center-trigger="true"
            onClick={() => setIsTaskCenterOpen((prev) => !prev)}
            className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium transition-all ${
              runningTasks.length > 0
                ? 'bg-cyan-950/60 border border-cyan-500/50 text-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.2)]'
                : pausedTasks.length > 0
                ? 'bg-amber-950/50 border border-amber-500/50 text-amber-300'
                : 'text-zinc-400 hover:bg-zinc-850 hover:text-white border border-transparent'
            }`}
            title="Task Activity & Management Center"
          >
            {runningTasks.length > 0 ? (
              <>
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-cyan-400" />
                <span className="font-mono text-[11px] font-semibold">
                  {runningTasks.length} Active {avgProgress}%
                </span>
              </>
            ) : pausedTasks.length > 0 ? (
              <>
                <Pause className="h-3.5 w-3.5 text-amber-400" />
                <span className="font-mono text-[11px] font-semibold">
                  {pausedTasks.length} Paused
                </span>
              </>
            ) : (
              <>
                <Activity className="h-3.5 w-3.5" />
                <span className="hidden md:inline text-[11px]">Tasks</span>
                {tasks.length > 0 && (
                  <span className="rounded-full bg-zinc-800 px-1.5 py-0.2 text-[9px] font-mono text-zinc-400">
                    {tasks.length}
                  </span>
                )}
              </>
            )}
          </button>

          <TaskCenterPopover
            isOpen={isTaskCenterOpen}
            onClose={() => setIsTaskCenterOpen(false)}
          />
        </div>

        {/* Settings Button */}
        <button
          type="button"
          onClick={onOpenSettings}
          className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-850 hover:text-white transition-colors"
          title="Viewer Settings & Customization"
        >
          <Settings className="h-4 w-4" />
        </button>

        {/* Window Aesthetic Buttons (Relocated to Right Side) */}
        <div className="flex items-center gap-1.5 ml-1.5 pl-2 border-l border-zinc-800/80">
          <button
            type="button"
            onClick={() => {
              if (document.fullscreenElement) {
                document.exitFullscreen?.();
              }
            }}
            className="h-2.5 w-2.5 rounded-full bg-amber-500/80 hover:bg-amber-400 hover:scale-125 transition-all"
            title="Minimize / Exit Fullscreen"
          />
          <button
            type="button"
            onClick={() => {
              if (!document.fullscreenElement) {
                document.documentElement.requestFullscreen?.();
              } else {
                document.exitFullscreen?.();
              }
            }}
            className="h-2.5 w-2.5 rounded-full bg-emerald-500/80 hover:bg-emerald-400 hover:scale-125 transition-all"
            title="Toggle Fullscreen"
          />
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Close VisionFlow window?')) {
                window.close();
              }
            }}
            className="h-2.5 w-2.5 rounded-full bg-rose-500/80 hover:bg-rose-400 hover:scale-125 transition-all"
            title="Close VisionFlow"
          />
        </div>
      </div>
    </header>
  );
};
