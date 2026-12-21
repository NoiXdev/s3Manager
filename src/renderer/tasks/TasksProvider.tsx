import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { notify } from '../lib/notify';
import type { DroppedFile, TaskVM } from '../views/types';
import { settle, type Settled } from './settle';
import { outcomeOf, taskReducer } from './taskState';
import { useSyncTask, type SyncRequest, type SyncRunInfo } from './useSyncTask';
import type { SyncResult } from '../../main/s3/sync';

export type { SyncRequest, SyncRunInfo } from './useSyncTask';

export interface UploadRequest { accountId: string; bucket: string; prefix: string; files: DroppedFile[] }
export interface DownloadRequest { accountId: string; bucket: string; key: string; versionId?: string }
export interface BulkDownloadRequest {
  accountId: string; bucket: string; basePrefix: string;
  items: { key: string; kind: 'folder' | 'object'; size?: number }[];
  conflict: 'skip' | 'overwrite' | 'keepBoth';
}

export interface TasksApi {
  tasks: TaskVM[];
  /** One task per file, labelled with the file's path; at most `MAX_PARALLEL_UPLOADS` run, the rest wait queued. */
  upload(req: UploadRequest): void;
  /** Labelled with the object's name. */
  download(req: DownloadRequest): void;
  /** One task for the whole selection. */
  downloadMany(req: BulkDownloadRequest): void;
  /** A sync run (bucket or local) as a tray task; resolves with the result, or null when it failed or was refused. */
  runSync(req: SyncRequest, label: string): Promise<SyncResult | null>;
  /** The active run, for the Sync screen's progress; null when none runs. One sync at a time (main's sync slot). */
  syncRun: SyncRunInfo | null;
  /** The result of the last finished run; cleared when a new run starts. */
  lastSyncResult: SyncResult | null;
  clearSyncResult(): void;
  /** Sync tasks are cancelled through `cancelSync`, the others through `transferCancel`. */
  cancel(id: string): void;
  /** Re-runs the original request as a new task and removes the old one. */
  retry(id: string): void;
  remove(id: string): void;
  clearFinished(): void;
}

const TasksContext = createContext<TasksApi | null>(null);

/**
 * Uploads that talk to main at once. Each holds a file stream and a part buffer there, so a folder of
 * thousands of files waits in the queue instead of opening them all.
 */
const MAX_PARALLEL_UPLOADS = 4;

/** Where an upload request writes. A file's retry keeps this and its own file, never the request's file list. */
interface UploadTarget { accountId: string; bucket: string; prefix: string }

/** One upload request's files still to settle; the listing refreshes once, when the last one has. */
interface UploadBatch extends UploadTarget {
  pending: number;
  /** Some file was (or may have been) written. */
  changed: boolean;
  /** Some file lies in a folder, so the bucket tree may have new rows. */
  folders: boolean;
}

function newBatch({ accountId, bucket, prefix }: UploadTarget, files: DroppedFile[]): UploadBatch {
  return {
    accountId, bucket, prefix,
    pending: files.length,
    changed: false,
    folders: files.some((f) => f.path.includes('/')),
  };
}

/** A bucket-tree level (`['tree', accountId, bucket, prefix]`) at or under the batch's prefix. */
function isTreeLevelUnder(queryKey: readonly unknown[], batch: UploadBatch): boolean {
  const [scope, accountId, bucket, prefix] = queryKey;
  return scope === 'tree' && accountId === batch.accountId && bucket === batch.bucket
    && typeof prefix === 'string' && prefix.startsWith(batch.prefix);
}

export function TasksProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { t } = useTranslation();
  const tRef = useRef(t);
  tRef.current = t;

  const [tasks, dispatch] = useReducer(taskReducer, []);
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  /**
   * Restarts the original request of a task (used by `retry`). Only failed and cancelled tasks can be
   * retried, so a task's entry goes when it is done or removed: it may hold a `File`.
   */
  const requests = useRef(new Map<string, () => boolean | void>());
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

  const begin = useCallback((task: TaskVM, restart: () => boolean | void, cancel: () => void) => {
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
    if (outcome === 'done') requests.current.delete(task.id);
    dispatch({ type: 'finish', id: task.id, outcome });
    if (typeof outcome === 'object' && !result.ok) {
      notify.fromError(tRef.current('tasks.failed', { label: task.label }), result.error);
      return 'failed';
    }
    return outcome === 'cancelled' ? 'cancelled' : 'done';
  }, []);

  const cancelTransfer = (id: string) => () => { void window.s3.transferCancel({ taskId: id }); };

  /** The upload queue: ids waiting for a slot, in order, and how each one starts. */
  const uploads = useRef({ running: 0, queue: [] as string[], starts: new Map<string, () => void>() });

  const pumpUploads = useCallback(() => {
    const u = uploads.current;
    while (u.running < MAX_PARALLEL_UPLOADS && u.queue.length > 0) {
      const id = u.queue.shift()!;
      const start = u.starts.get(id);
      if (!start) continue; // cancelled or removed while it waited
      u.starts.delete(id);
      u.running += 1;
      start();
    }
  }, []);

  const settleBatch = useCallback(
    (batch: UploadBatch, changed: boolean) => {
      if (changed) batch.changed = true;
      batch.pending -= 1;
      if (batch.pending > 0 || !batch.changed) return;
      // The keys come from the request, never from the currently selected account/bucket.
      void qc.invalidateQueries({ queryKey: ['objects', batch.accountId, batch.bucket] });
      if (batch.folders) void qc.invalidateQueries({ predicate: (q) => isTreeLevelUnder(q.queryKey, batch) });
    },
    [qc],
  );

  /** Queues one file; `pumpUploads` starts it when a slot is free. */
  const queueUpload = useCallback(
    (target: UploadTarget, dropped: DroppedFile, batch: UploadBatch) => {
      const id = crypto.randomUUID();
      const task: TaskVM = { id, kind: 'upload', label: dropped.path, state: 'queued', loaded: 0, total: null };
      const u = uploads.current;
      const cancel = () => {
        if (u.starts.delete(id)) {
          // Still waiting: nothing was sent, so there is nothing to abort and nothing was written.
          cancelers.current.delete(id);
          dispatch({ type: 'finish', id, outcome: 'cancelled' });
          settleBatch(batch, false);
          return;
        }
        void window.s3.transferCancel({ taskId: id });
      };
      const retry = () => {
        queueUpload(target, dropped, newBatch(target, [dropped]));
        pumpUploads();
      };
      begin(task, retry, cancel);
      u.starts.set(id, () => {
        dispatch({ type: 'run', id });
        void settle(() =>
          window.s3.uploadObject({
            accountId: target.accountId,
            bucket: target.bucket,
            key: `${target.prefix}${dropped.path}`,
            filePath: window.s3.getDropPath(dropped.file),
            contentType: dropped.file.type || undefined,
            uploadId: id,
          }),
        ).then((result) => {
          u.running -= 1;
          const outcome = finish(task, result);
          // A single PutObject may still commit after the abort, so a cancelled upload counts as a change too.
          settleBatch(batch, outcome !== 'failed');
          pumpUploads();
        });
      });
      u.queue.push(id);
    },
    [begin, finish, settleBatch, pumpUploads],
  );

  const upload = useCallback(
    (req: UploadRequest) => {
      const target: UploadTarget = { accountId: req.accountId, bucket: req.bucket, prefix: req.prefix };
      const batch = newBatch(target, req.files);
      for (const file of req.files) queueUpload(target, file, batch);
      pumpUploads();
    },
    [queueUpload, pumpUploads],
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

  /** `retryOf` names an earlier run whose failed files this one fetches again, into that run's folder. */
  const runBulkDownload = useCallback(
    (req: BulkDownloadRequest, retryOf?: string) => {
      const id = crypto.randomUUID();
      const task: TaskVM = {
        id, kind: 'download', label: tRef.current('tasks.bulkDownload', { count: req.items.length }),
        state: 'running', loaded: 0, total: null,
      };
      begin(task, () => runBulkDownload(req, retryOf), cancelTransfer(id));
      void settle(() => window.s3.downloadMany({ ...req, taskId: id, retryOf })).then((result) => {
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
          // A failed file leaves nothing behind, so retrying just those keys under the same policy is safe.
          const sizes = new Map(req.items.map((item) => [item.key, item.size]));
          const retryItems = failed.map((key) => ({ key, kind: 'object' as const, size: sizes.get(key) }));
          requests.current.set(id, () => runBulkDownload({ ...req, items: retryItems }, id));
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

  const { runSync, syncRun, lastSyncResult, clearSyncResult } = useSyncTask({ dispatch, begin, finish, cancelers });

  const api = useMemo<TasksApi>(
    () => ({
      tasks,
      runSync,
      syncRun,
      lastSyncResult,
      clearSyncResult,
      upload,
      download: runDownload,
      downloadMany: (req) => runBulkDownload(req),
      cancel: (id) => cancelers.current.get(id)?.(),
      retry: (id) => {
        const task = tasksRef.current.find((x) => x.id === id);
        const restart = requests.current.get(id);
        if (!task || !restart || (task.state !== 'failed' && task.state !== 'cancelled')) return;
        // A restart that is refused (returns false) leaves the old entry in place.
        if (restart() === false) return;
        forget(id);
        dispatch({ type: 'remove', id });
      },
      remove: (id) => {
        // A queued upload leaves the queue first, as if cancelled; nothing was sent for it.
        if (uploads.current.starts.has(id)) cancelers.current.get(id)?.();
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
    [tasks, runSync, syncRun, lastSyncResult, clearSyncResult, upload, runDownload, runBulkDownload, forget],
  );

  return <TasksContext.Provider value={api}>{children}</TasksContext.Provider>;
}

export function useTasks(): TasksApi {
  const api = useContext(TasksContext);
  if (!api) throw new Error('useTasks must be used inside TasksProvider');
  return api;
}
