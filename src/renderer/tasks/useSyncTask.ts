import { useCallback, useEffect, useRef, useState, type Dispatch, type MutableRefObject } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { notify } from '../lib/notify';
import type { LocalSyncArgs } from '../../main/s3/localSync';
import type { Endpoint, SyncProgress, SyncResult } from '../../main/s3/sync';
import type { TaskVM } from '../views/types';
import { settle, type Settled } from './settle';
import type { TaskAction } from './taskState';

export type SyncRequest =
  | { kind: 'bucket'; source: Endpoint; dest: Endpoint }
  | { kind: 'local'; args: LocalSyncArgs };

export interface SyncRunInfo {
  runId: string;
  progress: SyncProgress;
}

interface Deps {
  dispatch: Dispatch<TaskAction>;
  begin(task: TaskVM, restart: () => boolean | void, cancel: () => void): void;
  finish(task: TaskVM, result: Settled<unknown>): 'done' | 'cancelled' | 'failed';
  cancelers: MutableRefObject<Map<string, () => void>>;
}

/** The bucket the run wrote to, or null when it only wrote local files. */
function writtenBucket(req: SyncRequest): Endpoint | null {
  if (req.kind === 'bucket') return req.dest;
  return req.args.direction === 'upload' ? req.args.remote : null;
}

/**
 * Sync runs as tray tasks. One run at a time (main has a single sync slot): `runSync` refuses a second
 * one while a run is active. The run id doubles as the task id, so the tray can cancel it.
 */
export function useSyncTask({ dispatch, begin, finish, cancelers }: Deps) {
  const qc = useQueryClient();
  const { t } = useTranslation();
  const tRef = useRef(t);
  tRef.current = t;

  const [syncRun, setSyncRun] = useState<SyncRunInfo | null>(null);
  const [lastSyncResult, setLastSyncResult] = useState<SyncResult | null>(null);
  /** Id of the active run; progress of any other run is stale. Set synchronously to guard double submits. */
  const activeRun = useRef<string | null>(null);
  const runRef = useRef<(req: SyncRequest, label: string) => Promise<SyncResult | null>>(async () => null);

  useEffect(() => {
    const off = window.s3.onSyncProgress((p) => {
      if (p.runId !== activeRun.current) return;
      setSyncRun({ runId: p.runId, progress: p });
      dispatch({
        type: 'progress',
        id: p.runId,
        loaded: p.bytesCopied,
        total: p.phase === 'listing' ? null : p.bytesTotal,
        filesDone: p.copied,
        filesTotal: p.total,
      });
    });
    return () => { off(); };
  }, [dispatch]);

  const runSync = useCallback(
    async (req: SyncRequest, label: string): Promise<SyncResult | null> => {
      if (activeRun.current !== null) return null;
      const runId = crypto.randomUUID();
      activeRun.current = runId;
      const task: TaskVM = { id: runId, kind: 'sync', label, state: 'running', loaded: 0, total: null };
      begin(task, () => {
        // Refuse before anything is replaced: the old tray entry must stay when no new run starts.
        if (activeRun.current !== null) {
          notify.warning(tRef.current('tasks.syncBusy'));
          return false;
        }
        void runRef.current(req, label);
      }, () => { void window.s3.cancelSync({ runId }); });
      setLastSyncResult(null);
      setSyncRun({ runId, progress: { runId, phase: 'listing', copied: 0, total: 0, bytesCopied: 0, bytesTotal: 0, failed: 0 } });

      const result = await settle<SyncResult>(() =>
        req.kind === 'bucket'
          ? window.s3.runSync({ source: req.source, dest: req.dest, runId })
          : window.s3.localSyncRun({ ...req.args, runId }),
      );
      activeRun.current = null;
      setSyncRun(null);
      // Whatever the outcome, part of it may have been copied: refresh the bucket the request wrote to.
      const written = writtenBucket(req);
      if (written) void qc.invalidateQueries({ queryKey: ['objects', written.accountId, written.bucket] });

      if (!result.ok) {
        finish(task, result);
        return null;
      }
      const data = result.data;
      setLastSyncResult(data);
      cancelers.current.delete(runId);
      if (data.canceled) {
        dispatch({ type: 'finish', id: runId, outcome: 'cancelled' });
        notify.warning(tRef.current('sync.toast.canceled'));
      } else if (data.failed.length > 0) {
        const message = tRef.current('tasks.syncPartlyFailed', { count: data.failed.length });
        dispatch({ type: 'finish', id: runId, outcome: { error: message } });
        notify.error(tRef.current('tasks.failed', { label }), message);
      } else {
        dispatch({ type: 'finish', id: runId, outcome: 'done' });
        notify.success(tRef.current('sync.toast.synced', { count: data.copied }));
      }
      return data;
    },
    [begin, finish, dispatch, cancelers, qc],
  );
  runRef.current = runSync;

  const clearSyncResult = useCallback(() => setLastSyncResult(null), []);

  return { runSync, syncRun, lastSyncResult, clearSyncResult };
}
