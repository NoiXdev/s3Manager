import { useCallback, useReducer, useState } from 'react';
import { useSettings } from './hooks/useSettings';
import { useAppearance } from './screens/useAppearance';
import { useLanguage } from './hooks/useLanguage';
import { useAccounts } from './hooks/useAccounts';
import { navReducer, initialNav } from './navigation';
import { BucketSettingsScreen } from './screens/bucket/BucketSettingsScreen';
import { useF5Refresh } from './screens/useF5Refresh';
import { useTasks } from './tasks/TasksProvider';
import { AppShellView } from './views/shell/AppShellView';
import { splitTreeKey } from './views/files/drag';
import { toAccountVM } from './screens/accounts/toAccountVM';
import { useBucketTree } from './screens/shell/useBucketTree';
import { useAccountDialog } from './screens/accounts/useAccountDialog';
import { CreateBucket } from './screens/shell/CreateBucket';
import { AccountsScreen } from './screens/accounts/AccountsScreen';
import { FilesScreen } from './screens/files/FilesScreen';
import { ObjectDetailScreen } from './screens/files/ObjectDetailScreen';
import { useFileOps, type KeysScope } from './screens/files/useFileOps';
import { warnUnreadable } from './screens/files/warnUnreadable';
import { DashboardScreen } from './screens/dashboard/DashboardScreen';
import { SyncScreen } from './screens/sync/SyncScreen';
import { SettingsScreen } from './screens/settings/SettingsScreen';
import { StartupUpdateCheck } from './screens/settings/StartupUpdateCheck';
import i18n from './i18n';

export function App() {
  const { settings } = useSettings();
  useAppearance();
  useLanguage(settings.data?.language);

  const [nav, dispatch] = useReducer(navReducer, initialNav);
  useF5Refresh(nav);
  const accounts = useAccounts();
  const tree = useBucketTree(nav.accountId);
  const tasks = useTasks();
  const accountDialog = useAccountDialog({
    onSaved: (account) => dispatch({ type: 'account', accountId: account.id }),
  });
  const [createBucketOpen, setCreateBucketOpen] = useState(false);

  const { accountId, bucket } = nav;
  const refreshTree = tree.refresh;
  const onTreeChanged = useCallback(
    (prefix: string) => {
      if (bucket !== null) refreshTree(bucket, prefix);
    },
    [bucket, refreshTree],
  );
  const closeDetail = useCallback(() => dispatch({ type: 'open', key: null }), []);
  const onKeysGone = useCallback(
    (keys: string[], scope: KeysScope) => dispatch({ type: 'keysGone', ...scope, keys }),
    [],
  );
  const fileOps = useFileOps(accountId, bucket, { onKeysGone, onTreeChanged });

  const selectTreeKey = (key: string) => {
    const target = splitTreeKey(key);
    dispatch({ type: 'bucket', bucket: target.bucket });
    if (target.prefix !== '') dispatch({ type: 'prefix', prefix: target.prefix });
  };
  const openInFiles = (accountId: string, bucket: string | null) => {
    dispatch({ type: 'account', accountId });
    if (bucket !== null) dispatch({ type: 'bucket', bucket });
    else dispatch({ type: 'section', section: 'files' });
  };

  return (
    <>
      <StartupUpdateCheck />
        <AppShellView
          accounts={(accounts.data ?? []).map(toAccountVM)}
          accountId={nav.accountId}
          onAccountChange={(accountId) => dispatch({ type: 'account', accountId })}
          onAddAccount={() => accountDialog.open()}
          onCreateBucket={() => setCreateBucketOpen(true)}
          tree={tree.rows}
          currentTreeKey={nav.bucket ? (nav.prefix ? `${nav.bucket}/${nav.prefix}` : nav.bucket) : undefined}
          onTreeSelect={selectTreeKey}
          onTreeLoadChildren={tree.loadChildren}
          onTreeMove={(keys, targetPrefix) => void fileOps.move(keys, targetPrefix)}
          onTreeDropFiles={(files, targetPrefix) => {
            if (accountId !== null && bucket !== null) tasks.upload({ accountId, bucket, prefix: targetPrefix, files });
          }}
          onTreeUnreadableFiles={(paths) => warnUnreadable(paths, i18n.t)}
          treeRowActions={(row) =>
            row.parentKey == null
              ? [
                  {
                    label: i18n.t('shell.bucketSettings'),
                    handler: () => dispatch({ type: 'openBucketSettings', bucket: row.key }),
                  },
                ]
              : []
          }
          section={nav.section}
          onSectionChange={(section) => dispatch({ type: 'section', section })}
          tasks={tasks.tasks}
          taskHandlers={{
            onCancel: tasks.cancel,
            onRetry: tasks.retry,
            onRemove: tasks.remove,
            onClearFinished: tasks.clearFinished,
          }}
        >
          <main className="h-full overflow-hidden">
            {nav.section === 'files' ? (
              <FilesScreen
                nav={nav}
                dispatch={dispatch}
                onTreeChanged={onTreeChanged}
                detail={
                  nav.openKey !== null && nav.accountId !== null && nav.bucket !== null ? (
                    <ObjectDetailScreen
                      accountId={nav.accountId}
                      bucket={nav.bucket}
                      objectKey={nav.openKey}
                      tab={nav.detailTab}
                      onTabChange={(tab) => dispatch({ type: 'detailTab', tab })}
                      onClose={closeDetail}
                    />
                  ) : undefined
                }
              />
            ) : nav.section === 'accounts' ? (
              <AccountsScreen onAccountRemoved={(accountId) => dispatch({ type: 'accountRemoved', accountId })} />
            ) : nav.section === 'dashboard' ? (
              <DashboardScreen
                onOpenAccount={(accountId) => openInFiles(accountId, null)}
                onOpenBucket={(accountId, bucket) => openInFiles(accountId, bucket)}
                onAddAccount={() => accountDialog.open()}
              />
            ) : nav.section === 'bucketSettings' ? (
              nav.accountId !== null && nav.bucket !== null ? (
                <BucketSettingsScreen
                  accountId={nav.accountId}
                  bucket={nav.bucket}
                  tab={nav.bucketTab}
                  onTabChange={(tab) => dispatch({ type: 'bucketTab', tab })}
                  onBack={() => dispatch({ type: 'section', section: 'files' })}
                />
              ) : null
            ) : nav.section === 'sync' ? (
              <SyncScreen accountId={nav.accountId} bucket={nav.bucket} />
            ) : nav.section === 'settings' ? (
              <SettingsScreen />
            ) : null}
          </main>
        </AppShellView>
        {accountDialog.dialog}
        {nav.accountId !== null && (
          <CreateBucket
            accountId={nav.accountId}
            open={createBucketOpen}
            onClose={() => setCreateBucketOpen(false)}
            onCreated={(bucket) => dispatch({ type: 'bucket', bucket })}
          />
        )}
    </>
  );
}
