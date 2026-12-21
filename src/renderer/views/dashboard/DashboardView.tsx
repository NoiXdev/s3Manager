import { useTranslation } from 'react-i18next';
import { Button, Card, EmptyState, PageHeader, StatTile } from '@noix-dev/brix-react';
import type { AccountVM } from '../types';
import { ProviderBadge } from '../accounts/providerBadge';

export type DashboardAccount = AccountVM & {
  /** `null` while the account's buckets are still loading. */
  bucketCount: number | null;
  /** The bucket names shown as shortcuts, once loaded. */
  buckets?: string[];
  /** Why the buckets could not be listed. */
  error?: string;
};

export interface DashboardViewProps {
  accounts: DashboardAccount[];
  totals: { accounts: number; buckets: number; providers: number };
  onOpenAccount(id: string): void;
  onOpenBucket(id: string, bucket: string): void;
  onAddAccount(): void;
}

function AccountCard({
  account,
  onOpenAccount,
  onOpenBucket,
}: {
  account: DashboardAccount;
} & Pick<DashboardViewProps, 'onOpenAccount' | 'onOpenBucket'>) {
  const { t } = useTranslation();
  const loaded = account.bucketCount !== null && account.error === undefined;
  return (
    <Card className="gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-label={t('dashboard.openAccountAria', { label: account.label })}
          onClick={() => onOpenAccount(account.id)}
          className="focus-visible:ring-ring rounded font-medium outline-none hover:underline focus-visible:ring-2"
        >
          {account.label}
        </button>
        <ProviderBadge provider={account.provider} />
        {loaded && (
          <span className="text-muted-foreground text-xs">
            {t('dashboard.bucketCount', { count: account.bucketCount ?? 0 })}
          </span>
        )}
      </div>
      {account.error === undefined && account.bucketCount === null && (
        <p className="text-muted-foreground text-sm">{t('dashboard.loadingBuckets')}</p>
      )}
      {account.error !== undefined && (
        <p className="text-destructive text-sm">
          {t('dashboard.loadError')}
          <span className="text-muted-foreground ms-2">{account.error}</span>
        </p>
      )}
      {loaded && account.buckets !== undefined && account.buckets.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {account.buckets.map((bucket) => (
            <Button key={bucket} size="sm" variant="outline" onClick={() => onOpenBucket(account.id, bucket)}>
              {bucket}
            </Button>
          ))}
        </div>
      )}
    </Card>
  );
}

/** Totals and one card per account; the cards open the account or one of its buckets. */
export function DashboardView({ accounts, totals, onOpenAccount, onOpenBucket, onAddAccount }: DashboardViewProps) {
  const { t } = useTranslation();
  if (accounts.length === 0) {
    return (
      <EmptyState
        size="page"
        className="h-full"
        title={t('dashboard.emptyTitle')}
        description={t('dashboard.emptyHelp')}
        actions={<Button onClick={onAddAccount}>{t('accounts.add')}</Button>}
      />
    );
  }
  return (
    <div className="flex h-full min-h-0 flex-col overflow-auto">
      <PageHeader title={t('dashboard.title')} />
      <div className="flex flex-col gap-4 px-6 pb-6">
        <div className="grid grid-cols-3 gap-3">
          <StatTile label={t('dashboard.accounts')} value={totals.accounts} />
          <StatTile label={t('dashboard.buckets')} value={totals.buckets} />
          <StatTile label={t('dashboard.providers')} value={totals.providers} />
        </div>
        <div className="flex flex-col gap-3">
          {accounts.map((account) => (
            <AccountCard key={account.id} account={account} onOpenAccount={onOpenAccount} onOpenBucket={onOpenBucket} />
          ))}
        </div>
      </div>
    </div>
  );
}
