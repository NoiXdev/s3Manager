import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@noix-dev/brix-react';
import { useAccounts, useRemoveAccount } from '../../hooks/useAccounts';
import { humanErrorMessage } from '../../lib/result';
import { notify } from '../../lib/notify';
import { TabGate } from '../../views/shared/TabGate';
import { AccountsView } from '../../views/accounts/AccountsView';
import { toAccountVM } from './toAccountVM';
import { useAccountDialog } from './useAccountDialog';
import { useAccountExport } from './useAccountExport';
import { useAccountImport } from './useAccountImport';

/** The accounts table with add/edit, export, import and remove wired to the main process. */
export function AccountsScreen({ onAccountRemoved }: { onAccountRemoved(id: string): void }) {
  const { t } = useTranslation();
  const accounts = useAccounts();
  const remove = useRemoveAccount();
  const removing = useRef(new Set<string>());
  const accountDialog = useAccountDialog();
  const exporter = useAccountExport();
  const importer = useAccountImport();

  if (accounts.isPending || accounts.isError) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <PageHeader title={t('nav.accounts')} />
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

  // mutateAsync, so the removal is still reported if this screen unmounts while it runs.
  const onRemove = async (id: string) => {
    if (removing.current.has(id)) return;
    removing.current.add(id);
    try {
      await remove.mutateAsync(id);
      onAccountRemoved(id);
    } catch (error) {
      notify.error(humanErrorMessage(error));
    } finally {
      removing.current.delete(id);
    }
  };

  return (
    <>
      <AccountsView
        accounts={accounts.data.map(toAccountVM)}
        onAdd={() => accountDialog.open()}
        onEdit={accountDialog.open}
        onRemove={(id) => void onRemove(id)}
        onExport={exporter.open}
        onImport={importer.open}
      />
      {accountDialog.dialog}
      {exporter.dialog}
      {importer.dialog}
    </>
  );
}
