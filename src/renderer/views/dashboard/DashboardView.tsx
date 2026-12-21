import { useTranslation } from 'react-i18next';
import { Button, EmptyState, PageHeader } from '@noix-dev/brix-react';
import type { DashboardAccount } from '../types';

export type { DashboardAccount } from '../types';
import { ProviderBadge } from '../accounts/providerBadge';

export interface DashboardViewProps {
  accounts: DashboardAccount[];
  totals: { accounts: number; buckets: number; providers: number };
  onOpenAccount(id: string): void;
  onOpenBucket(id: string, bucket: string): void;
  onAddAccount(): void;
}

function AccountRow({
  account,
  onOpenAccount,
  onOpenBucket,
}: {
  account: DashboardAccount;
} & Pick<DashboardViewProps, 'onOpenAccount' | 'onOpenBucket'>) {
  const { t } = useTranslation();
  const loaded = account.bucketCount !== null && account.error === undefined;
  return (
    <li className="flex flex-col gap-1.5 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="link"
          className="h-auto p-0 font-medium"
          aria-label={t('dashboard.openAccountAria', { label: account.label })}
          onClick={() => onOpenAccount(account.id)}
        >
          {account.label}
        </Button>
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
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {account.buckets.map((bucket) => (
            <Button
              key={bucket}
              variant="link"
              size="sm"
              className="text-muted-foreground hover:text-foreground h-auto p-0"
              onClick={() => onOpenBucket(account.id, bucket)}
            >
              {bucket}
            </Button>
          ))}
        </div>
      )}
    </li>
  );
}

function Total({ label, value }: { label: string; value: number }) {
  return (
    <dl className="flex flex-col gap-0.5 px-4 py-3 first:ps-0">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
    </dl>
  );
}

/** Totals in one row, then a flat list of accounts; a row opens the account or one of its buckets. */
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
      <div className="flex flex-col px-6 pb-6">
        <div className="divide-border border-border flex divide-x border-b">
          <Total label={t('dashboard.accounts')} value={totals.accounts} />
          <Total label={t('dashboard.buckets')} value={totals.buckets} />
          <Total label={t('dashboard.providers')} value={totals.providers} />
        </div>
        <ul className="divide-border flex flex-col divide-y">
          {accounts.map((account) => (
            <AccountRow key={account.id} account={account} onOpenAccount={onOpenAccount} onOpenBucket={onOpenBucket} />
          ))}
        </ul>
      </div>
    </div>
  );
}
