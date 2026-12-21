import { useMemo } from 'react';
import { DashboardView, type DashboardAccount } from '../src/renderer/views/dashboard/DashboardView';
import { accounts, buckets } from './fixtures';
import type { SectionProps } from './placeholders';

/** Ready mock: the first account loaded, the second still loading, the third failed. */
function rowsFor(mockState: SectionProps['mockState']): DashboardAccount[] {
  if (mockState === 'empty') return [];
  return accounts.map((account, index): DashboardAccount => {
    if (mockState === 'loading' || (mockState === 'ready' && index === 1)) return { ...account, bucketCount: null };
    if (mockState === 'error' || (mockState === 'ready' && index === 2)) {
      return { ...account, bucketCount: 0, error: 'connect ECONNREFUSED 127.0.0.1:9000' };
    }
    const names = (buckets[account.id] ?? []).map((b) => b.name);
    return { ...account, bucketCount: names.length, buckets: names };
  });
}

/** Totals and cards over the fixtures; rows navigate through the mock app's own state. */
export function DashboardSection({ mockState, setSection, setAccountId, setBucketName }: SectionProps) {
  const rows = useMemo(() => rowsFor(mockState), [mockState]);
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
