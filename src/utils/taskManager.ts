import { useState, useEffect } from 'react';

export type TaskType = 'scan' | 'duplicates' | 'download' | 'bulk_operation' | 'export' | 'other';
export type TaskStatus = 'running' | 'paused' | 'completed' | 'failed' | 'stopped';

export interface AppTask {
  id: string;
  title: string;
  type: TaskType;
  status: TaskStatus;
  progress: number; // 0 - 100
  current?: number;
  total?: number;
  statusText?: string;
  startedAt: number;
  completedAt?: number;
  error?: string;
  canPause?: boolean;
  canCancel?: boolean;
}

type TaskListener = (tasks: AppTask[]) => void;

class TaskManagerService {
  private tasks: AppTask[] = [];
  private listeners: Set<TaskListener> = new Set();

  public subscribe(listener: TaskListener): () => void {
    this.listeners.add(listener);
    listener([...this.tasks]);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    const snapshot = [...this.tasks];
    this.listeners.forEach((l) => l(snapshot));
  }

  public getTasks(): AppTask[] {
    return [...this.tasks];
  }

  public getTask(id: string): AppTask | undefined {
    return this.tasks.find((t) => t.id === id);
  }

  public register(params: {
    id: string;
    title: string;
    type: TaskType;
    total?: number;
    statusText?: string;
    canPause?: boolean;
    canCancel?: boolean;
  }): AppTask {
    const existingIndex = this.tasks.findIndex((t) => t.id === params.id);
    const newTask: AppTask = {
      id: params.id,
      title: params.title,
      type: params.type,
      status: 'running',
      progress: 0,
      current: 0,
      total: params.total || 0,
      statusText: params.statusText || 'Starting task...',
      startedAt: Date.now(),
      canPause: params.canPause !== false,
      canCancel: params.canCancel !== false,
    };

    if (existingIndex >= 0) {
      this.tasks[existingIndex] = newTask;
    } else {
      this.tasks.unshift(newTask);
    }

    this.notify();
    return newTask;
  }

  public update(id: string, updates: Partial<AppTask>): void {
    const task = this.tasks.find((t) => t.id === id);
    if (!task) return;

    if (updates.current !== undefined && task.total && task.total > 0) {
      const computedProgress = Math.min(100, Math.round((updates.current / task.total) * 100));
      if (updates.progress === undefined) {
        updates.progress = computedProgress;
      }
    }

    Object.assign(task, updates);
    this.notify();
  }

  public pause(id: string): void {
    const task = this.tasks.find((t) => t.id === id);
    if (!task || task.status !== 'running') return;
    task.status = 'paused';
    task.statusText = task.statusText ? `${task.statusText} (Paused)` : 'Paused';
    this.notify();
  }

  public resume(id: string): void {
    const task = this.tasks.find((t) => t.id === id);
    if (!task || task.status !== 'paused') return;
    task.status = 'running';
    if (task.statusText) {
      task.statusText = task.statusText.replace(/\s*\(Paused\)$/i, '');
    }
    this.notify();
  }

  public stop(id: string): void {
    const task = this.tasks.find((t) => t.id === id);
    if (!task || task.status === 'completed' || task.status === 'stopped') return;
    task.status = 'stopped';
    task.completedAt = Date.now();
    task.statusText = 'Stopped by user';
    this.notify();
  }

  public complete(id: string, statusText?: string): void {
    const task = this.tasks.find((t) => t.id === id);
    if (!task) return;
    task.status = 'completed';
    task.progress = 100;
    if (task.total) task.current = task.total;
    task.completedAt = Date.now();
    task.statusText = statusText || 'Completed successfully';
    this.notify();
  }

  public fail(id: string, error: string): void {
    const task = this.tasks.find((t) => t.id === id);
    if (!task) return;
    task.status = 'failed';
    task.completedAt = Date.now();
    task.error = error;
    task.statusText = `Failed: ${error}`;
    this.notify();
  }

  public remove(id: string): void {
    this.tasks = this.tasks.filter((t) => t.id !== id);
    this.notify();
  }

  public clearCompleted(): void {
    this.tasks = this.tasks.filter((t) => t.status === 'running' || t.status === 'paused');
    this.notify();
  }

  public pauseAll(): void {
    let changed = false;
    this.tasks.forEach((t) => {
      if (t.status === 'running') {
        t.status = 'paused';
        t.statusText = t.statusText ? `${t.statusText} (Paused)` : 'Paused';
        changed = true;
      }
    });
    if (changed) this.notify();
  }

  public resumeAll(): void {
    let changed = false;
    this.tasks.forEach((t) => {
      if (t.status === 'paused') {
        t.status = 'running';
        if (t.statusText) {
          t.statusText = t.statusText.replace(/\s*\(Paused\)$/i, '');
        }
        changed = true;
      }
    });
    if (changed) this.notify();
  }

  public stopAll(): void {
    let changed = false;
    this.tasks.forEach((t) => {
      if (t.status === 'running' || t.status === 'paused') {
        t.status = 'stopped';
        t.completedAt = Date.now();
        t.statusText = 'Stopped by user';
        changed = true;
      }
    });
    if (changed) this.notify();
  }

  public isPaused(id: string): boolean {
    const task = this.tasks.find((t) => t.id === id);
    return task?.status === 'paused';
  }

  public isStopped(id: string): boolean {
    const task = this.tasks.find((t) => t.id === id);
    return !task || task.status === 'stopped' || task.status === 'failed';
  }

  /**
   * Helper for long-running async loops.
   * Awaits if the task is paused until resumed, or returns false if stopped.
   * Returns true if processing should proceed.
   */
  public async pauseCheck(id: string, delayMs = 150): Promise<boolean> {
    while (this.isPaused(id)) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    return !this.isStopped(id);
  }
}

export const taskManager = new TaskManagerService();

export function useTaskManagerTasks(): AppTask[] {
  const [tasks, setTasks] = useState<AppTask[]>(() => taskManager.getTasks());

  useEffect(() => {
    return taskManager.subscribe((nextTasks) => {
      setTasks(nextTasks);
    });
  }, []);

  return tasks;
}
