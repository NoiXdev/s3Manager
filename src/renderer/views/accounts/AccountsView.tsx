import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  PageHeader,
  type DataTableColumn,
  type RowMenuAction,
} from '@noix-dev/brix-react';
import type { AccountVM } from '../types';
import { ProviderBadge } from './providerBadge';

export interface AccountsViewProps {
  accounts: AccountVM[];
  onAdd(): void;
  onEdit(id: string): void;
  onRemove(id: string): void;
  onExport(ids: string[]): void;
  onImport(): void;
}

const cells: Record<string, (state: { row: AccountVM }) => React.ReactNode> = {
  label: ({ row }) => row.label,
  provider: ({ row }) => <ProviderBadge provider={row.provider} />,
  endpoint: ({ row }) => row.endpoint ?? '—',
  region: ({ row }) => row.region,
};

/** The stored accounts: add, import, and per-row edit, export and remove (remove asks first). */
export function AccountsView({ accounts, onAdd, onEdit, onRemove, onExport, onImport }: AccountsViewProps) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<string[]>([]);
  const [removing, setRemoving] = useState<AccountVM | null>(null);

  const columns = useMemo<DataTableColumn[]>(
    () => [
      { key: 'label', label: t('accounts.label'), alwaysVisible: true, truncate: true },
      { key: 'provider', label: t('accounts.provider'), width: '14rem' },
      { key: 'endpoint', label: t('accounts.endpointUrl'), truncate: true },
      { key: 'region', label: t('accounts.region'), width: '10rem' },
    ],
    [t],
  );

  const rowActions = (account: AccountVM): RowMenuAction[] => [
    { label: t('accounts.edit'), handler: () => onEdit(account.id), testid: 'accounts-row-edit' },
    { label: t('accounts.export'), handler: () => onExport([account.id]), testid: 'accounts-row-export' },
    { label: t('accounts.remove'), handler: () => setRemoving(account), danger: true, testid: 'accounts-row-remove' },
  ];

  // Keep the order the table shows, and drop ids of accounts that have since gone.
  const selectedIds = accounts.filter((a) => selected.includes(a.id)).map((a) => a.id);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title={t('nav.accounts')}
        actions={
          <>
            <Button size="sm" onClick={onAdd}>
              {t('accounts.add')}
            </Button>
            <Button size="sm" variant="outline" onClick={onImport}>
              {t('transfer.importAccounts')}
            </Button>
          </>
        }
      />
      {accounts.length === 0 ? (
        <EmptyState
          size="page"
          className="flex-1"
          title={t('accounts.emptyTitle')}
          description={t('accounts.emptyHelp')}
          actions={<Button onClick={onAdd}>{t('accounts.add')}</Button>}
        />
      ) : (
        <DataTable<AccountVM>
          className="min-h-0 flex-1"
          aria-label={t('accounts.tableLabel')}
          columns={columns}
          rows={accounts}
          rowKey={(account) => account.id}
          rowLabel={(account) => account.label}
          cells={cells}
          sort={null}
          selectedKeys={selectedIds}
          onSelectedKeysChange={(keys) => setSelected(keys.map(String))}
          selectionCount
          rowActions={rowActions}
          flush
          toolbar={({ columnMenu }) => (
            <div className="flex flex-1 items-center gap-2 px-4">
              {selectedIds.length > 0 && (
                <div role="group" aria-label={t('accounts.selectionActions')} className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => onExport(selectedIds)}>
                    {t('accounts.exportSelected')}
                  </Button>
                </div>
              )}
              <div className="ms-auto">{columnMenu}</div>
            </div>
          )}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        tone="danger"
        title={t('accounts.removeConfirm', { label: removing?.label ?? '' })}
        confirmLabel={t('accounts.removeConfirmLabel')}
        onConfirm={() => {
          if (removing) onRemove(removing.id);
          setRemoving(null);
        }}
      />
    </div>
  );
}
