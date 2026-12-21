import { useMemo, useState } from 'react';
import { DashboardView, type DashboardAccount } from '../src/renderer/views/dashboard/DashboardView';
import { accounts, buckets } from './fixtures';
import type { SectionProps } from './placeholders';

/** Ready mock: the first account loaded, the second still loading, the third failed; `allLoaded` loads them all. */
function rowsFor(mockState: SectionProps['mockState'], allLoaded = false): DashboardAccount[] {
  if (mockState === 'empty') return [];
  const mixed = mockState === 'ready' && !allLoaded;
  return accounts.map((account, index): DashboardAccount => {
    if (mockState === 'loading' || (mixed && index === 1)) return { ...account, bucketCount: null };
    if (mockState === 'error' || (mixed && index === 2)) {
      return { ...account, bucketCount: 0, error: 'connect ECONNREFUSED 127.0.0.1:9000' };
    }
    const names = (buckets[account.id] ?? []).map((b) => b.name);
    return { ...account, bucketCount: names.length, buckets: names };
  });
}

/** Totals and cards over the fixtures; rows navigate through the mock app's own state. */
export function DashboardSection({ mockState, setSection, setAccountId, setBucketName, boot }: SectionProps) {
  const [allLoaded] = useState(boot?.dashboardLoaded ?? false);
  const rows = useMemo(() => rowsFor(mockState, allLoaded), [mockState, allLoaded]);
  const totals = {
    accounts: rows.length,
    buckets: rows.reduce((sum, row) => sum + (row.bucketCount ?? 0), 0),
    providers: new Set(rows.map((row) => row.provider)).size,
  };
  return (
    <DashboardView
      accounts={rows}
      totals={totals}
      onOpenAccount={(id) => {
        setAccountId(id);
        setSection('files');
      }}
      onOpenBucket={(id, bucket) => {
        setAccountId(id);
        setBucketName(bucket);
        setSection('files');
      }}
      onAddAccount={() => setSection('accounts')}
    />
  );
}
