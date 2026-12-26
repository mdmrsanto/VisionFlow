import React, { useRef, useEffect } from 'react';
import {
  Activity,
  X,
  Play,
  Pause,
  Square,
  CheckCircle2,
  AlertCircle,
  HardDrive,
  Copy,
  Globe,
  Sparkles,
  Download,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { AppTask, TaskType, taskManager, useTaskManagerTasks } from '../utils/taskManager';

interface TaskCenterPopoverProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TaskCenterPopover: React.FC<TaskCenterPopoverProps> = ({ isOpen, onClose }) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const tasks = useTaskManagerTasks();

  // Close on outside click or Esc
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('[data-task-center-trigger="true"]')) {
        return;
      }
      if (popoverRef.current && !popoverRef.current.contains(target as Node)) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const runningCount = tasks.filter((t) => t.status === 'running').length;
  const pausedCount = tasks.filter((t) => t.status === 'paused').length;
  const finishedCount = tasks.filter((t) => t.status === 'completed' || t.status === 'stopped' || t.status === 'failed').length;

  const getTaskIcon = (type: TaskType) => {
    switch (type) {
      case 'scan':
        return <HardDrive className="h-4 w-4 text-amber-400 shrink-0" />;
      case 'duplicates':
        return <Copy className="h-4 w-4 text-purple-400 shrink-0" />;
      case 'download':
        return <Globe className="h-4 w-4 text-cyan-400 shrink-0" />;
      case 'bulk_operation':
        return <Sparkles className="h-4 w-4 text-indigo-400 shrink-0" />;
      case 'export':
        return <Download className="h-4 w-4 text-emerald-400 shrink-0" />;
      default:
        return <Activity className="h-4 w-4 text-sky-400 shrink-0" />;
    }
  };

  const formatElapsed = (startedAt: number, completedAt?: number) => {
    const end = completedAt || Date.now();
    const sec = Math.max(0, Math.floor((end - startedAt) / 1000));
    if (sec < 60) return `${sec}s`;
    const min = Math.floor(sec / 60);
    const remSec = sec % 60;
    return `${min}m ${remSec}s`;
  };

  return (
    <div
      ref={popoverRef}
      className="sm:absolute sm:right-0 sm:top-12 fixed top-14 right-3 left-3 sm:left-auto sm:w-96 z-50 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-zinc-800 bg-zinc-950/95 shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150 overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800/80 px-4 py-3 bg-zinc-900/60">
        <div className="flex items-center gap-2">
          <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-1.5 text-sky-400">
            <Activity className="h-4 w-4 animate-pulse" />
          </div>
          <div>
            <h3 className="font-semibold text-xs text-white">Task & Activity Center</h3>
            <div className="flex items-center gap-1.5 text-[10px] text-zinc-400 mt-0.5">
              <span className="flex items-center gap-1 text-cyan-300">
                <span className={`h-1.5 w-1.5 rounded-full ${runningCount > 0 ? 'bg-cyan-400 animate-ping' : 'bg-zinc-600'}`} />
                {runningCount} Running
              </span>
              <span>•</span>
              <span className={pausedCount > 0 ? 'text-amber-400' : 'text-zinc-500'}>
                {pausedCount} Paused
              </span>
              <span>•</span>
              <span className="text-zinc-500">{finishedCount} Done</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white transition-colors"
          title="Close Task Center"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Global Actions Toolbar */}
      {tasks.length > 0 && (
        <div className="flex items-center justify-between border-b border-zinc-800/60 bg-zinc-900/30 px-4 py-1.5 text-[11px]">
          <div className="flex items-center gap-1.5">
            {runningCount > 0 && (
              <button
                type="button"
                onClick={() => taskManager.pauseAll()}
                className="flex items-center gap-1 rounded bg-zinc-800/80 px-2 py-0.5 font-medium text-amber-300 hover:bg-zinc-700 transition-colors"
                title="Pause all running tasks"
              >
                <Pause className="h-3 w-3" />
                Pause All
              </button>
            )}
            {pausedCount > 0 && (
              <button
                type="button"
                onClick={() => taskManager.resumeAll()}
                className="flex items-center gap-1 rounded bg-zinc-800/80 px-2 py-0.5 font-medium text-emerald-300 hover:bg-zinc-700 transition-colors"
                title="Resume all paused tasks"
              >
                <Play className="h-3 w-3" />
                Resume All
              </button>
            )}
          </div>

          {finishedCount > 0 && (
            <button
              type="button"
              onClick={() => taskManager.clearCompleted()}
              className="flex items-center gap-1 text-[10px] text-zinc-400 hover:text-white transition-colors ml-auto"
              title="Clear completed and stopped tasks"
            >
              <Trash2 className="h-3 w-3" />
              Clear Finished
            </button>
          )}
        </div>
      )}

      {/* Task List */}
      <div className="max-h-80 overflow-y-auto divide-y divide-zinc-800/60 p-2 space-y-2">
        {tasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center px-4">
            <div className="rounded-full bg-zinc-900 p-3 text-zinc-600 mb-2">
              <Activity className="h-6 w-6" />
            </div>
            <p className="text-xs font-semibold text-zinc-300">No Active Background Tasks</p>
            <p className="text-[11px] text-zinc-500 mt-1 max-w-[240px]">
              Library scans, duplicate comparisons, and file imports will show live progress and controls here.
            </p>
          </div>
        ) : (
          tasks.map((task) => {
            const isRunning = task.status === 'running';
            const isPaused = task.status === 'paused';
            const isCompleted = task.status === 'completed';
            const isStopped = task.status === 'stopped';
            const isFailed = task.status === 'failed';

            return (
              <div
                key={task.id}
                className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-3 hover:border-zinc-700 transition-all space-y-2"
              >
                {/* Title & Status */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <div className="mt-0.5 p-1 rounded-md bg-zinc-800/80 border border-zinc-700/50">
                      {getTaskIcon(task.type)}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold text-zinc-200 truncate" title={task.title}>
                        {task.title}
                      </h4>
                      <p className="text-[10px] text-zinc-500 font-mono mt-0.5">
                        Duration: {formatElapsed(task.startedAt, task.completedAt)}
                      </p>
                    </div>
                  </div>

                  {/* Status Badge */}
                  <div className="shrink-0">
                    {isRunning && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[9px] font-bold text-cyan-300">
                        <RefreshCw className="h-2.5 w-2.5 animate-spin" />
                        RUNNING
                      </span>
                    )}
                    {isPaused && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[9px] font-bold text-amber-300">
                        <Pause className="h-2.5 w-2.5" />
                        PAUSED
                      </span>
                    )}
                    {isCompleted && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-bold text-emerald-300">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        DONE
                      </span>
                    )}
                    {isStopped && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[9px] font-bold text-zinc-400">
                        <Square className="h-2 w-2" />
                        STOPPED
                      </span>
                    )}
                    {isFailed && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[9px] font-bold text-rose-300">
                        <AlertCircle className="h-2.5 w-2.5" />
                        FAILED
                      </span>
                    )}
                  </div>
                </div>

                {/* Progress Bar */}
                <div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400 mb-1">
                    <span className="truncate pr-2 text-zinc-300 font-sans">
                      {task.statusText || (isCompleted ? 'Finished' : 'In progress...')}
                    </span>
                    <span className="shrink-0 font-semibold text-zinc-200">
                      {task.progress}%
                      {task.total ? ` (${task.current || 0}/${task.total})` : ''}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className={`h-full transition-all duration-300 ${
                        isPaused
                          ? 'bg-amber-500'
                          : isFailed
                          ? 'bg-rose-500'
                          : isCompleted
                          ? 'bg-emerald-500'
                          : 'bg-gradient-to-r from-sky-500 via-cyan-400 to-indigo-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, task.progress))}%` }}
                    />
                  </div>
                </div>

                {/* Controls */}
                <div className="flex items-center justify-end gap-1.5 pt-1">
                  {isRunning && (
                    <>
                      {task.canPause !== false && (
                        <button
                          type="button"
                          onClick={() => taskManager.pause(task.id)}
                          className="flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[10px] font-medium text-amber-300 hover:bg-zinc-700 hover:text-white transition-colors"
                          title="Pause task execution"
                        >
                          <Pause className="h-3 w-3" />
                          Pause
                        </button>
                      )}
                      {task.canCancel !== false && (
                        <button
                          type="button"
                          onClick={() => taskManager.stop(task.id)}
                          className="flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[10px] font-medium text-zinc-400 hover:bg-rose-950/50 hover:text-rose-300 hover:border-rose-800 transition-colors"
                          title="Stop and terminate task"
                        >
                          <Square className="h-3 w-3" />
                          Stop
                        </button>
                      )}
                    </>
                  )}

                  {isPaused && (
                    <>
                      <button
                        type="button"
                        onClick={() => taskManager.resume(task.id)}
                        className="flex items-center gap-1 rounded-md border border-emerald-600/40 bg-emerald-950/40 px-2 py-0.5 text-[10px] font-medium text-emerald-300 hover:bg-emerald-900/60 hover:text-white transition-colors"
                        title="Resume task execution"
                      >
                        <Play className="h-3 w-3" />
                        Resume
                      </button>
                      {task.canCancel !== false && (
                        <button
                          type="button"
                          onClick={() => taskManager.stop(task.id)}
                          className="flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[10px] font-medium text-zinc-400 hover:bg-zinc-700 hover:text-white transition-colors"
                          title="Stop and terminate task"
                        >
                          <Square className="h-3 w-3" />
                          Stop
                        </button>
                      )}
                    </>
                  )}

                  {(isCompleted || isStopped || isFailed) && (
                    <button
                      type="button"
                      onClick={() => taskManager.remove(task.id)}
                      className="flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[10px] font-medium text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 transition-colors"
                      title="Dismiss from activity center"
                    >
                      <X className="h-3 w-3" />
                      Dismiss
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
