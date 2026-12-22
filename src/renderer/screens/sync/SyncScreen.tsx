import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@noix-dev/brix-react';
import { useAccounts } from '../../hooks/useAccounts';
import { useLocalSync } from '../../hooks/useLocalSync';
import { useSync } from '../../hooks/useSync';
import { notify } from '../../lib/notify';
import { unwrap } from '../../lib/result';
import { useTasks } from '../../tasks/TasksProvider';
import { TabGate } from '../../views/shared/TabGate';
import { SyncView } from '../../views/sync/SyncView';
import type { EndpointVM, SyncChange, SyncDirection, SyncResultVM, SyncRunState, SyncTab } from '../../views/types';
import { toAccountVM } from '../accounts/toAccountVM';
import { useBucketsFor } from './useBucketsFor';
import { useSyncPlan } from './useSyncPlan';
import { validateEndpoints } from './validateEndpoints';
import type { LocalSyncArgs } from '../../../main/s3/localSync';
import type { Endpoint, SyncProgress, SyncResult } from '../../../main/s3/sync';

const EMPTY: EndpointVM = { accountId: null, bucket: null, prefix: '' };

const toEndpoint = (e: EndpointVM): Endpoint => ({ accountId: e.accountId!, bucket: e.bucket!, prefix: e.prefix });
const describeEndpoint = (e: EndpointVM) => `${e.bucket}/${e.prefix}`;

const toRunState = (p: SyncProgress): SyncRunState => ({
  phase: p.phase === 'listing' ? 'listing' : 'copying',
  copied: p.copied,
  total: p.total,
  bytesCopied: p.bytesCopied,
  bytesTotal: p.bytesTotal,
  ...(p.currentKey ? { currentKey: p.currentKey } : {}),
});

const toResultVM = (r: SyncResult): SyncResultVM => ({
  copied: r.copied,
  bytes: r.bytesCopied,
  failed: r.failed.length,
  canceled: r.canceled,
  failures: r.failed,
});

export interface SyncScreenProps {
  /** The current navigation context: the default source (bucket sync) or bucket (local sync). */
  accountId: string | null;
  bucket: string | null;
}

/** Bucket → bucket and local ↔ bucket sync. The form is local; the run itself lives in the task store. */
export function SyncScreen({ accountId, bucket }: SyncScreenProps) {
  const { t } = useTranslation();
  const accounts = useAccounts();
  const tasks = useTasks();
  const { plan: bucketPlan } = useSync();
  const { plan: localPlan } = useLocalSync();
  const syncPlan = useSyncPlan();

  const [tab, setTab] = useState<SyncTab>('bucket');
  const [source, setSource] = useState<EndpointVM>({ accountId, bucket, prefix: '' });
  const [dest, setDest] = useState<EndpointVM>(EMPTY);
  const [localDir, setLocalDir] = useState<string | null>(null);
  const [direction, setDirection] = useState<SyncDirection>('upload');
  const [localEndpoint, setLocalEndpoint] = useState<EndpointVM>({ accountId, bucket, prefix: '' });

  const bucketsFor = useBucketsFor([source.accountId, dest.accountId, localEndpoint.accountId]);

  /** An edit makes the shown plan and result stale. */
  const clearOutputs = () => {
    syncPlan.clear();
    tasks.clearSyncResult();
  };

  // An endpoint whose account was removed reads as unset: the plan and result made for it are stale.
  const { clear: clearPlan } = syncPlan;
  const { clearSyncResult } = tasks;
  useEffect(() => {
    if (!accounts.data) return;
    const known = new Set(accounts.data.map((a) => a.id));
    if ([source, dest, localEndpoint].some((e) => e.accountId !== null && !known.has(e.accountId))) {
      clearPlan();
      clearSyncResult();
    }
  }, [accounts.data, source, dest, localEndpoint, clearPlan, clearSyncResult]);

  if (accounts.isPending || accounts.isError) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <PageHeader title={t('nav.sync')} />
        <div className="px-4">
          <TabGate
            status={accounts.isPending ? { state: 'loading' } : { state: 'error', message: accounts.error.message }}
          >
            {null}
          </TabGate>
        </div>
      </div>
    );
  }

  const known = new Set(accounts.data.map((a) => a.id));
  // An account that was removed meanwhile is no endpoint any more.
  const live = (e: EndpointVM): EndpointVM => (e.accountId !== null && !known.has(e.accountId) ? EMPTY : e);
  const [src, dst, loc] = [live(source), live(dest), live(localEndpoint)];

  const localArgs = (): LocalSyncArgs => ({ direction, localPath: localDir!, remote: toEndpoint(loc) });

  const chooseDir = async () => {
    try {
      const picked = unwrap(await window.s3.selectSyncDirectory());
      if (picked) {
        setLocalDir(picked);
        clearOutputs();
      }
    } catch (e) {
      notify.fromError(t('tasks.failed', { label: t('sync.folder.choose') }), { message: e instanceof Error ? e.message : String(e) });
    }
  };

  const preview = () => {
    tasks.clearSyncResult();
    if (tab === 'bucket') {
      void syncPlan.compute(() => bucketPlan.mutateAsync({ source: toEndpoint(src), dest: toEndpoint(dst) }));
    } else {
      void syncPlan.compute(() => localPlan.mutateAsync(localArgs()));
    }
  };

  const run = async () => {
    const label =
      tab === 'bucket'
        ? `${describeEndpoint(src)} → ${describeEndpoint(dst)}`
        : direction === 'upload'
          ? `${localDir} → ${describeEndpoint(loc)}`
          : `${describeEndpoint(loc)} → ${localDir}`;
    const request =
      tab === 'bucket'
        ? ({ kind: 'bucket', source: toEndpoint(src), dest: toEndpoint(dst) } as const)
        : ({ kind: 'local', args: localArgs() } as const);
    // A finished run (cancelled or not) used up the plan; a refused or failed one keeps it.
    if ((await tasks.runSync(request, label)) !== null) syncPlan.clear();
  };

  const change = (patch: SyncChange) => {
    if (patch.source) setSource(patch.source);
    if (patch.dest) setDest(patch.dest);
    if (patch.direction) setDirection(patch.direction);
    if (patch.localEndpoint) setLocalEndpoint(patch.localEndpoint);
    clearOutputs();
  };

  return (
    <SyncView
      tab={tab}
      onTabChange={(next) => {
        setTab(next);
        clearOutputs();
      }}
      source={src}
      dest={dst}
      local={{ dir: localDir, direction, endpoint: loc }}
      accounts={accounts.data.map(toAccountVM)}
      bucketsFor={bucketsFor}
      validation={validateEndpoints(src, dst)}
      plan={syncPlan.plan}
      planning={syncPlan.planning}
      run={tasks.syncRun ? toRunState(tasks.syncRun.progress) : null}
      result={tasks.lastSyncResult ? toResultVM(tasks.lastSyncResult) : null}
      on={{
        change,
        chooseDir: () => void chooseDir(),
        preview,
        run: () => void run(),
        cancel: () => {
          if (tasks.syncRun) tasks.cancel(tasks.syncRun.runId);
        },
      }}
    />
  );
}
