import { useCallback, useReducer, useState } from 'react';
import { useSettings } from './hooks/useSettings';
import { useAppearance } from './screens/useAppearance';
import { useLanguage } from './hooks/useLanguage';
import { useAccounts } from './hooks/useAccounts';
import { navReducer, initialNav } from './navigation';
import { useF5Refresh } from './screens/useF5Refresh';
import { useTasks } from './tasks/TasksProvider';
import { AppShellView } from './views/shell/AppShellView';
import { splitTreeKey } from './views/files/drag';
import { toAccountVM } from './screens/accounts/toAccountVM';
import { useBucketTree } from './screens/shell/useBucketTree';
import { QuickAddAccount } from './screens/shell/QuickAddAccount';
import { CreateBucket } from './screens/shell/CreateBucket';
import { ConnectionsScreen } from './components/connections/ConnectionsScreen';
import { FilesScreen } from './screens/files/FilesScreen';
import { ObjectDetailScreen } from './screens/files/ObjectDetailScreen';
import { useFileOps } from './screens/files/useFileOps';
import { ToastProvider } from './components/ui/ToastProvider';
import { Dashboard } from './components/dashboard/Dashboard';
import { CorsEditor } from './components/cors/CorsEditor';
import { ObjectLockEditor } from './components/objectlock/ObjectLockEditor';
import { VersioningEditor } from './components/versioning/VersioningEditor';
import { SyncSection } from './components/sync/SyncSection';
import { SyncRunProvider } from './components/sync/SyncRunProvider';
import { SettingsScreen } from './components/settings/SettingsScreen';
import { StartupUpdateCheck } from './components/StartupUpdateCheck';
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
  const [addAccountOpen, setAddAccountOpen] = useState(false);
  const [createBucketOpen, setCreateBucketOpen] = useState(false);
  // Once Sync is opened, keep it mounted (hidden when inactive) so an in-flight
  // sync's progress/result and active sub-tab survive navigating to other sections.
  const [syncVisited, setSyncVisited] = useState(false);
  if (nav.section === 'sync' && !syncVisited) setSyncVisited(true);

  const { accountId, bucket } = nav;
  const refreshTree = tree.refresh;
  const onTreeChanged = useCallback(
    (prefix: string) => {
      if (bucket !== null) refreshTree(bucket, prefix);
    },
    [bucket, refreshTree],
  );
  const closeDetail = useCallback(() => dispatch({ type: 'open', key: null }), []);
  const onKeysGone = useCallback((keys: string[]) => dispatch({ type: 'keysGone', keys }), []);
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
    <ToastProvider>
      <StartupUpdateCheck />
      <SyncRunProvider>
        <AppShellView
          accounts={(accounts.data ?? []).map(toAccountVM)}
          accountId={nav.accountId}
          onAccountChange={(accountId) => dispatch({ type: 'account', accountId })}
          onAddAccount={() => setAddAccountOpen(true)}
          onCreateBucket={() => setCreateBucketOpen(true)}
          tree={tree.rows}
          currentTreeKey={nav.bucket ? (nav.prefix ? `${nav.bucket}/${nav.prefix}` : nav.bucket) : undefined}
          onTreeSelect={selectTreeKey}
          onTreeLoadChildren={tree.loadChildren}
          onTreeMove={(keys, targetPrefix) => void fileOps.move(keys, targetPrefix)}
          onTreeDropFiles={(files, targetPrefix) => {
            if (accountId !== null && bucket !== null) tasks.upload({ accountId, bucket, prefix: targetPrefix, files });
          }}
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
              <ConnectionsScreen onAccountRemoved={(accountId) => dispatch({ type: 'accountRemoved', accountId })} />
            ) : nav.section === 'dashboard' ? (
              <Dashboard
                onOpenAccount={(accountId) => openInFiles(accountId, null)}
                onOpenBucket={(accountId, bucket) => openInFiles(accountId, bucket)}
              />
            ) : nav.section === 'bucketSettings' ? (
              <div className="h-full overflow-auto">
                <CorsEditor accountId={nav.accountId} bucket={nav.bucket} />
                <VersioningEditor accountId={nav.accountId} bucket={nav.bucket} />
                <ObjectLockEditor accountId={nav.accountId} bucket={nav.bucket} />
              </div>
            ) : nav.section === 'settings' ? (
              <SettingsScreen />
            ) : null}

            {/* Sync stays mounted once opened (hidden when inactive) so a running
                sync keeps its progress, result, and active sub-tab across navigation. */}
            {syncVisited && (
              <div className={nav.section === 'sync' ? 'h-full' : 'hidden'}>
                <SyncSection initialAccountId={nav.accountId} initialBucket={nav.bucket} />
              </div>
            )}
          </main>
        </AppShellView>
        <QuickAddAccount
          open={addAccountOpen}
          onClose={() => setAddAccountOpen(false)}
          onCreated={(account) => dispatch({ type: 'account', accountId: account.id })}
        />
        {nav.accountId !== null && (
          <CreateBucket
            accountId={nav.accountId}
            open={createBucketOpen}
            onClose={() => setCreateBucketOpen(false)}
            onCreated={(bucket) => dispatch({ type: 'bucket', bucket })}
          />
        )}
      </SyncRunProvider>
    </ToastProvider>
  );
}
