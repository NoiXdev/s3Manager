import { useTranslation } from 'react-i18next';
import { PageHeader } from '@noix-dev/brix-react';
import { useAccounts } from '../../hooks/useAccounts';
import { useAllBuckets } from '../../hooks/useAllBuckets';
import { humanErrorMessage } from '../../lib/result';
import { TabGate } from '../../views/shared/TabGate';
import { DashboardView, type DashboardAccount } from '../../views/dashboard/DashboardView';
import { toAccountVM } from '../accounts/toAccountVM';

export interface DashboardScreenProps {
  onOpenAccount(id: string): void;
  onOpenBucket(id: string, bucket: string): void;
  onAddAccount(): void;
}

/** Accounts with their buckets (one request per account) and the totals over what has loaded. */
export function DashboardScreen({ onOpenAccount, onOpenBucket, onAddAccount }: DashboardScreenProps) {
  const { t } = useTranslation();
  const accounts = useAccounts();
  const perAccount = useAllBuckets(accounts.data ?? []);

  if (accounts.isPending || accounts.isError) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <PageHeader title={t('dashboard.title')} />
        <div className="px-6">
          <TabGate
            status={
              accounts.isPending ? { state: 'loading' } : { state: 'error', message: humanErrorMessage(accounts.error) }
            }
          >
            {null}
          </TabGate>
        </div>
      </div>
    );
  }

  const rows = accounts.data.map((account, i): DashboardAccount => {
    const vm = toAccountVM(account);
    const result = perAccount[i];
    if (result?.isError) return { ...vm, bucketCount: 0, error: result.error ?? t('dashboard.loadError') };
    if (result === undefined || result.isLoading) return { ...vm, bucketCount: null };
    return { ...vm, bucketCount: result.buckets.length, buckets: result.buckets };
  });
  const totals = {
    accounts: rows.length,
    buckets: rows.reduce((sum, row) => sum + (row.bucketCount ?? 0), 0),
    providers: new Set(accounts.data.map((account) => account.provider)).size,
  };

  return (
    <DashboardView
      accounts={rows}
      totals={totals}
      onOpenAccount={onOpenAccount}
      onOpenBucket={onOpenBucket}
      onAddAccount={onAddAccount}
    />
  );
}
