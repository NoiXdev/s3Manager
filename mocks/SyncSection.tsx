import { useCallback, useEffect, useRef, useState } from 'react';
import { SyncView, type SyncDirection, type SyncPlanVM, type SyncResultVM, type SyncRunState, type SyncTab } from '../src/renderer/views/sync/SyncView';
import type { EndpointVM } from '../src/renderer/views/types';
import { accounts, buckets } from './fixtures';
import type { SectionProps } from './placeholders';

const EMPTY: EndpointVM = { accountId: null, bucket: null, prefix: '' };
const PLAN_MS = 600;
const LIST_MS = 1000;
const TICK_MS = 250;
const TOTAL = 24;
const BYTES_PER_OBJECT = 3_400_000;

/** A deterministic sample (at most 10): every third entry differs in size, the rest are new. */
function sampleFor(toCopy: number): SyncPlanVM['sample'] {
  return Array.from({ length: Math.min(10, toCopy) }, (_, i) => ({
    relKey: `photos/2026/été & más/IMG_${String(i + 1).padStart(4, '0')}+raw.jpg`,
    reason: i % 3 === 2 ? ('size' as const) : ('missing' as const),
  }));
}

/** The plan a preview of a prefix that is not in sync comes back with. */
const fullPlan = (): SyncPlanVM => ({ toCopy: TOTAL, upToDate: 9, bytes: TOTAL * BYTES_PER_OBJECT, sample: sampleFor(TOTAL) });

/** Where a URL-opened running sync stands; it holds still there, so a screenshot is repeatable. */
const BOOT_COPIED = 9;
const BOOT_DIR = '/Users/me/Pictures/Vacation 2026';

const sameBucket = (a: EndpointVM, b: EndpointVM) => a.accountId === b.accountId && a.bucket === b.bucket;

/** Identical = same account, bucket and prefix; overlap = same bucket and one prefix starts with the other. */
export function validate(source: EndpointVM, dest: EndpointVM): 'identical' | 'overlap' | null {
  if (!source.accountId || !source.bucket || !dest.accountId || !dest.bucket) return null;
  if (!sameBucket(source, dest)) return null;
  if (source.prefix === dest.prefix) return 'identical';
  if (source.prefix.startsWith(dest.prefix) || dest.prefix.startsWith(source.prefix)) return 'overlap';
  return null;
}

/** Holds the sync form state and fakes preview and run with timers; everything is cleared on unmount and account change. */
export function SyncSection({ account, boot }: SectionProps) {
  // The URL may open the local tab with a folder and bucket chosen, a preview shown, or a run under way.
  const bootLocal = boot?.syncTab === 'local';
  const bootStage = boot?.syncStage ?? 'form';
  const [tab, setTab] = useState<SyncTab>(boot?.syncTab ?? 'bucket');
  const [source, setSource] = useState<EndpointVM>({ accountId: accounts[0].id, bucket: buckets[accounts[0].id][0]?.name ?? null, prefix: 'logs/' });
  const [dest, setDest] = useState<EndpointVM>({ accountId: accounts[0].id, bucket: buckets[accounts[0].id][0]?.name ?? null, prefix: 'backup/' });
  const [localDir, setLocalDir] = useState<string | null>(bootLocal ? BOOT_DIR : null);
  const [direction, setDirection] = useState<SyncDirection>('upload');
  const [localEndpoint, setLocalEndpoint] = useState<EndpointVM>(
    bootLocal ? { accountId: accounts[0].id, bucket: buckets[accounts[0].id][0]?.name ?? null, prefix: 'photos/' } : EMPTY,
  );

  const [plan, setPlan] = useState<SyncPlanVM | null>(bootStage === 'form' ? null : fullPlan);
  const [planning, setPlanning] = useState(false);
  const [run, setRun] = useState<SyncRunState | null>(() =>
    bootStage === 'running'
      ? {
          phase: 'copying',
          copied: BOOT_COPIED,
          total: TOTAL,
          bytesCopied: BOOT_COPIED * BYTES_PER_OBJECT,
          bytesTotal: TOTAL * BYTES_PER_OBJECT,
          currentKey: sampleFor(TOTAL)[BOOT_COPIED % 10].relKey,
        }
      : null,
  );
  const [result, setResult] = useState<SyncResultVM | null>(null);
  const bootRunning = useRef(bootStage === 'running');

  const timers = useRef(new Set<ReturnType<typeof setTimeout | typeof setInterval>>());
  const runRef = useRef<{ copied: number; cancel(): void } | null>(null);

  const clearTimers = useCallback(() => {
    timers.current.forEach((id) => {
      clearTimeout(id);
      clearInterval(id);
    });
    timers.current.clear();
    runRef.current = null;
  }, []);

  useEffect(() => clearTimers, [clearTimers]);
  // The selected account changed: abandon whatever is in flight. Not on mount, which would drop a URL-opened state.
  const seenAccount = useRef(account?.id);
  useEffect(() => {
    if (seenAccount.current === account?.id) return;
    seenAccount.current = account?.id;
    clearTimers();
    setPlanning(false);
    setRun(null);
    setPlan(null);
    setResult(null);
  }, [account?.id, clearTimers]);

  const validation = tab === 'bucket' ? validate(source, dest) : null;
  const clearOutputs = () => {
    setPlan(null);
    setResult(null);
  };

  const preview = () => {
    clearOutputs();
    setPlanning(true);
    const id = setTimeout(() => {
      timers.current.delete(id);
      setPlanning(false);
      // Prefix "empty/" previews as already in sync, so both plan outcomes are reachable.
      const inSync = (tab === 'bucket' ? source.prefix : localEndpoint.prefix).startsWith('empty');
      setPlan(inSync ? { toCopy: 0, upToDate: 31, bytes: 0, sample: [] } : fullPlan());
    }, PLAN_MS);
    timers.current.add(id);
  };

  const finish = (copied: number, canceled: boolean) => {
    clearTimers();
    setRun(null);
    setPlan(null);
    setResult({ copied, bytes: copied * BYTES_PER_OBJECT, failed: !canceled && copied === TOTAL ? 2 : 0, canceled });
  };

  // A URL-opened run can still be cancelled; it reports what it had copied. Mount only (StrictMode's
  // second mount too, whose cleanup cleared the ref).
  useEffect(() => {
    if (bootRunning.current) runRef.current = { copied: BOOT_COPIED, cancel: () => finish(BOOT_COPIED, true) };
  }, []);

  const startRun = () => {
    if (!plan) return;
    setResult(null);
    setRun({ phase: 'listing', copied: 0, total: plan.toCopy, bytesCopied: 0, bytesTotal: plan.bytes });
    const state = { copied: 0, cancel: () => finish(state.copied, true) };
    runRef.current = state;
    const start = setTimeout(() => {
      timers.current.delete(start);
      const ticker = setInterval(() => {
        state.copied += 1;
        if (state.copied >= plan.toCopy) return finish(state.copied, false);
        setRun({
          phase: 'copying',
          copied: state.copied,
          total: plan.toCopy,
          bytesCopied: state.copied * BYTES_PER_OBJECT,
          bytesTotal: plan.bytes,
          currentKey: `photos/2026/été & más/IMG_${String(state.copied + 1).padStart(4, '0')}+raw.jpg`,
        });
      }, TICK_MS);
      timers.current.add(ticker);
      setRun((prev) => (prev ? { ...prev, phase: 'copying' } : prev));
    }, LIST_MS);
    timers.current.add(start);
  };

  return (
    <SyncView
      tab={tab}
      onTabChange={(next) => {
        setTab(next);
        clearOutputs();
      }}
      source={source}
      dest={dest}
      local={{ dir: localDir, direction, endpoint: localEndpoint }}
      accounts={accounts}
      bucketsFor={(accountId) => buckets[accountId] ?? []}
      validation={validation}
      plan={plan}
      planning={planning}
      run={run}
      result={result}
      on={{
        change: (patch) => {
          if (patch.source) setSource(patch.source);
          if (patch.dest) setDest(patch.dest);
          if (patch.direction) setDirection(patch.direction);
          if (patch.localEndpoint) setLocalEndpoint(patch.localEndpoint);
          clearOutputs();
        },
        chooseDir: () => {
          setLocalDir('/Users/me/Pictures/Vacation 2026');
          clearOutputs();
        },
        preview,
        run: startRun,
        cancel: () => runRef.current?.cancel(),
      }}
    />
  );
}
