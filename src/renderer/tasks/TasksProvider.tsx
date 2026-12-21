import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { notify } from '../lib/notify';
import type { DroppedFile, TaskVM } from '../views/types';
import { outcomeOf, taskReducer } from './taskState';

export interface UploadRequest { accountId: string; bucket: string; prefix: string; files: DroppedFile[] }
export interface DownloadRequest { accountId: string; bucket: string; key: string; versionId?: string }
export interface BulkDownloadRequest {
  accountId: string; bucket: string; basePrefix: string;
  items: { key: string; kind: 'folder' | 'object'; size?: number }[];
  conflict: 'skip' | 'overwrite' | 'keepBoth';
}

export interface TasksApi {
  tasks: TaskVM[];
  /** One task per file, labelled with the file's path. */
  upload(req: UploadRequest): void;
  /** Labelled with the object's name. */
  download(req: DownloadRequest): void;
  /** One task for the whole selection. */
  downloadMany(req: BulkDownloadRequest): void;
  cancel(id: string): void;
  /** Re-runs the original request as a new task and removes the old one. */
  retry(id: string): void;
  remove(id: string): void;
  clearFinished(): void;
}

type Settled<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

/** A rejected IPC call is reported like a failed `Result`. */
async function settle<T>(call: () => Promise<Settled<T>>): Promise<Settled<T>> {
  try {
    return await call();
  } catch (e) {
    return { ok: false, error: { code: 'Error', message: e instanceof Error ? e.message : String(e) } };
  }
}

const TasksContext = createContext<TasksApi | null>(null);

export function TasksProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { t } = useTranslation();
  const tRef = useRef(t);
  tRef.current = t;

  const [tasks, dispatch] = useReducer(taskReducer, []);
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  /** Restarts the original request of a task (used by `retry`). */
  const requests = useRef(new Map<string, () => void>());
  /** Per-kind cancel routing; a task kind registers how its running request is aborted. */
  const cancelers = useRef(new Map<string, () => void>());

  useEffect(() => {
    const offUpload = window.s3.onUploadProgress((p) =>
      dispatch({ type: 'progress', id: p.uploadId, loaded: p.loaded, total: p.total }),
    );
    const offDownload = window.s3.onDownloadProgress((p) =>
      dispatch({
        type: 'progress', id: p.taskId, loaded: p.loaded, total: p.total, filesDone: p.filesDone, filesTotal: p.filesTotal,
      }),
    );
    return () => { offUpload(); offDownload(); };
  }, []);

  const begin = useCallback((task: TaskVM, restart: () => void, cancel: () => void) => {
    requests.current.set(task.id, restart);
    cancelers.current.set(task.id, cancel);
    dispatch({ type: 'start', task });
  }, []);

  const forget = useCallback((id: string) => {
    requests.current.delete(id);
    cancelers.current.delete(id);
  }, []);

  const finish = useCallback((task: TaskVM, result: Settled<unknown>): 'done' | 'cancelled' | 'failed' => {
    cancelers.current.delete(task.id);
    const outcome = outcomeOf(result);
    dispatch({ type: 'finish', id: task.id, outcome });
    if (typeof outcome === 'object' && !result.ok) {
      notify.fromError(tRef.current('tasks.failed', { label: task.label }), result.error);
      return 'failed';
    }
    return outcome === 'cancelled' ? 'cancelled' : 'done';
  }, []);

  const cancelTransfer = (id: string) => () => { void window.s3.transferCancel({ taskId: id }); };

  const runUpload = useCallback(
    (req: UploadRequest, dropped: DroppedFile) => {
      const id = crypto.randomUUID();
      const task: TaskVM = { id, kind: 'upload', label: dropped.path, state: 'running', loaded: 0, total: null };
      begin(task, () => runUpload(req, dropped), cancelTransfer(id));
      void settle(() =>
        window.s3.uploadObject({
          accountId: req.accountId,
          bucket: req.bucket,
          key: `${req.prefix}${dropped.path}`,
          filePath: window.s3.getDropPath(dropped.file),
          contentType: dropped.file.type || undefined,
          uploadId: id,
        }),
      ).then((result) => {
        const outcome = finish(task, result);
        // A single PutObject may still commit after the abort, so a cancelled upload refreshes the listing too.
        // The key comes from the request, never from the currently selected account/bucket.
        if (outcome !== 'failed') void qc.invalidateQueries({ queryKey: ['objects', req.accountId, req.bucket] });
      });
    },
    [begin, finish, qc],
  );

  const runDownload = useCallback(
    (req: DownloadRequest) => {
      const id = crypto.randomUUID();
      const task: TaskVM = {
        id, kind: 'download', label: req.key.split('/').filter(Boolean).pop() ?? req.key,
        state: 'running', loaded: 0, total: null,
      };
      begin(task, () => runDownload(req), cancelTransfer(id));
      void settle(() => window.s3.downloadObject({ ...req, taskId: id })).then((result) => {
        if (result.ok && result.data.path === null) {
          // Save dialog dismissed: nothing was downloaded, so leave no trace.
          forget(id);
          dispatch({ type: 'remove', id });
          return;
        }
        finish(task, result);
      });
    },
    [begin, finish, forget],
  );

  const runBulkDownload = useCallback(
    (req: BulkDownloadRequest) => {
      const id = crypto.randomUUID();
      const task: TaskVM = {
        id, kind: 'download', label: tRef.current('tasks.bulkDownload', { count: req.items.length }),
        state: 'running', loaded: 0, total: null,
      };
      begin(task, () => runBulkDownload(req), cancelTransfer(id));
      void settle(() => window.s3.downloadMany({ ...req, taskId: id })).then((result) => {
        if (result.ok && result.data.dir === null) {
          forget(id);
          dispatch({ type: 'remove', id });
          return;
        }
        if (result.ok && result.data.failed.length > 0) {
          // Some files could not be downloaded: the task as a whole failed, with one error toast only.
          const { count, failed, skipped } = result.data;
          const message = tRef.current('tasks.bulkPartlyFailed', { failed: failed.length, total: count + failed.length });
          cancelers.current.delete(id);
          dispatch({ type: 'finish', id, outcome: { error: message } });
          if (skipped.length > 0) notify.warning(tRef.current('tasks.conflictsSkipped', { count: skipped.length }));
          notify.error(tRef.current('tasks.failed', { label: task.label }), message);
          return;
        }
        if (finish(task, result) !== 'done' || !result.ok) return;
        const { count, skipped } = result.data;
        if (skipped.length > 0) notify.warning(tRef.current('tasks.conflictsSkipped', { count: skipped.length }));
        if (count > 0) notify.success(tRef.current('tasks.bulkDone', { count }));
      });
    },
    [begin, finish, forget],
  );

  const api = useMemo<TasksApi>(
    () => ({
      tasks,
      upload: (req) => req.files.forEach((f) => runUpload(req, f)),
      download: runDownload,
      downloadMany: runBulkDownload,
      cancel: (id) => cancelers.current.get(id)?.(),
      retry: (id) => {
        const task = tasksRef.current.find((x) => x.id === id);
        const restart = requests.current.get(id);
        if (!task || !restart || (task.state !== 'failed' && task.state !== 'cancelled')) return;
        forget(id);
        dispatch({ type: 'remove', id });
        restart();
      },
      remove: (id) => {
        forget(id);
        dispatch({ type: 'remove', id });
      },
      clearFinished: () => {
        for (const x of tasksRef.current) {
          if (x.state !== 'queued' && x.state !== 'running') forget(x.id);
        }
        dispatch({ type: 'clearFinished' });
      },
    }),
    [tasks, runUpload, runDownload, runBulkDownload, forget],
  );

  return <TasksContext.Provider value={api}>{children}</TasksContext.Provider>;
}

export function useTasks(): TasksApi {
  const api = useContext(TasksContext);
  if (!api) throw new Error('useTasks must be used inside TasksProvider');
  return api;
}
