import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { unwrap } from '../../lib/result';
import { useToast } from '../ui/ToastProvider';
import type { SyncProgress, SyncResult } from '../../../main/s3/sync';
import type { SyncEndpoints } from '../../hooks/useSync';
import type { LocalSyncArgs } from '../../../main/s3/localSync';

const LISTING = { phase: 'listing', copied: 0, total: 0, bytesCopied: 0, bytesTotal: 0, failed: 0 } as const;

interface SyncRunContextValue {
  running: boolean;
  progress: SyncProgress | null;
  result: SyncResult | null;
  runBucket: (args: SyncEndpoints) => Promise<SyncResult>;
  runLocal: (args: LocalSyncArgs) => Promise<SyncResult>;
  cancel: () => void;
  clearResult: () => void;
}

const SyncRunContext = createContext<SyncRunContextValue | null>(null);

export function SyncRunProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { show } = useToast();
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<SyncProgress | null>(null);
  const [result, setResult] = useState<SyncResult | null>(null);
  // Id of the run this provider currently owns; events and results of any other run are stale.
  const currentRunId = useRef<string | null>(null);

  useEffect(() => {
    const unsubscribe = window.s3.onSyncProgress((p) => {
      if (p.runId === currentRunId.current) setProgress(p);
    });
    return () => { unsubscribe(); };
  }, []);

  const execute = useCallback(
    async (runFn: (runId: string) => Promise<SyncResult>): Promise<SyncResult> => {
      const runId = crypto.randomUUID();
      currentRunId.current = runId;
      setRunning(true);
      setResult(null);
      setProgress({ ...LISTING, runId });
      try {
        const r = await runFn(runId);
        if (currentRunId.current !== runId) return r; // superseded by a newer run: not ours to show
        setResult(r);
        show(r.canceled ? t('sync.toast.canceled') : t('sync.toast.synced', { count: r.copied }));
        return r;
      } catch (e) {
        if (currentRunId.current === runId) show((e as Error).message, 'error');
        throw e;
      } finally {
        if (currentRunId.current === runId) {
          currentRunId.current = null;
          setRunning(false);
          setProgress(null);
        }
      }
    },
    [show, t],
  );

  const runBucket = useCallback(
    (args: SyncEndpoints) => execute(async (runId) => unwrap(await window.s3.runSync({ ...args, runId }))),
    [execute],
  );
  const runLocal = useCallback(
    (args: LocalSyncArgs) => execute(async (runId) => unwrap(await window.s3.localSyncRun({ ...args, runId }))),
    [execute],
  );
  const cancel = useCallback(() => {
    const runId = currentRunId.current;
    if (runId) void window.s3.cancelSync({ runId });
  }, []);
  const clearResult = useCallback(() => setResult(null), []);

  return (
    <SyncRunContext.Provider value={{ running, progress, result, runBucket, runLocal, cancel, clearResult }}>
      {children}
    </SyncRunContext.Provider>
  );
}

export function useSyncRun(): SyncRunContextValue {
  const ctx = useContext(SyncRunContext);
  if (!ctx) throw new Error('useSyncRun must be used within a SyncRunProvider');
  return ctx;
}
