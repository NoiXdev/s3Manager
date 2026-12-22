import type { TaskVM } from '../views/types';

export type TaskAction =
  | { type: 'start'; task: TaskVM }
  /** A queued task got its slot and its request is sent. */
  | { type: 'run'; id: string }
  | { type: 'progress'; id: string; loaded: number; total: number | null; filesDone?: number; filesTotal?: number }
  | { type: 'finish'; id: string; outcome: 'done' | 'cancelled' | { error: string } }
  | { type: 'remove'; id: string }
  | { type: 'clearFinished' };

const isActive = (t: TaskVM) => t.state === 'queued' || t.state === 'running';

export function taskReducer(tasks: TaskVM[], action: TaskAction): TaskVM[] {
  switch (action.type) {
    case 'start':
      return [...tasks, action.task];
    case 'run':
      if (!tasks.some((t) => t.id === action.id && t.state === 'queued')) return tasks;
      return tasks.map((t) => (t.id === action.id ? { ...t, state: 'running' } : t));
    case 'progress': {
      const current = tasks.find((t) => t.id === action.id);
      if (!current || !isActive(current)) return tasks;
      return tasks.map((t) =>
        t.id === action.id
          ? {
              ...t,
              state: 'running',
              loaded: action.loaded,
              total: action.total,
              ...(action.filesDone !== undefined ? { filesDone: action.filesDone } : {}),
              ...(action.filesTotal !== undefined ? { filesTotal: action.filesTotal } : {}),
            }
          : t,
      );
    }
    case 'finish':
      return tasks.map((t) => {
        if (t.id !== action.id) return t;
        const next: TaskVM = { ...t, state: 'done' };
        delete next.error;
        if (action.outcome === 'cancelled') next.state = 'cancelled';
        else if (typeof action.outcome === 'object') {
          next.state = 'failed';
          next.error = action.outcome.error;
        }
        return next;
      });
    case 'remove':
      return tasks.filter((t) => t.id !== action.id);
    case 'clearFinished':
      return tasks.filter(isActive);
  }
}

/** `Cancelled` → 'cancelled'; any other failure → { error: `${code}: ${message}` }. */
export function outcomeOf(
  result: { ok: true } | { ok: false; error: { code: string; message: string } },
): 'done' | 'cancelled' | { error: string } {
  if (result.ok) return 'done';
  if (result.error.code === 'Cancelled') return 'cancelled';
  return { error: `${result.error.code}: ${result.error.message}` };
}
