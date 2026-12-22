import { useCallback, useState, type Dispatch, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { pickFiles, type TableSort } from '@noix-dev/brix-core';
import { notify } from '../../lib/notify';
import type { NavAction, NavState } from '../../navigation';
import { useTasks } from '../../tasks/TasksProvider';
import type { DownloadConflictPolicy } from '../../views/files/DownloadConflictDialogView';
import { FilesView, type FilesAction } from '../../views/files/FilesView';
import type { DroppedFile } from '../../views/types';
import { FileDialogs, type OpenDialog } from './FileDialogs';
import { useFileOps, type KeysScope } from './useFileOps';
import { useListing } from './useListing';
import { warnUnreadable } from './warnUnreadable';

export interface FilesScreenProps {
  nav: NavState;
  dispatch: Dispatch<NavAction>;
  /** The detail panel; shown next to the table while set. */
  detail?: ReactNode;
  /** A bucket-tree level (`''` = bucket root) whose folders changed. */
  onTreeChanged(prefix: string): void;
}

/** A sort belongs to one bucket of one account; it starts over for another, not for another prefix. */
interface ScopedSort {
  scope: string;
  value: TableSort;
}

export function FilesScreen({ nav, dispatch, detail, onTreeChanged }: FilesScreenProps) {
  const { t } = useTranslation();
  const tasks = useTasks();
  const { accountId, bucket, prefix } = nav;

  const scope = `${accountId ?? ''}\n${bucket ?? ''}`;
  const [scoped, setScoped] = useState<ScopedSort>({ scope, value: null });
  if (scoped.scope !== scope) setScoped({ scope, value: null });
  const sort = scoped.scope === scope ? scoped.value : null;
  const listing = useListing(accountId, bucket, prefix, sort);

  const [dialog, setDialog] = useState<OpenDialog>(null);
  const onKeysGone = useCallback(
    (keys: string[], scope: KeysScope) => dispatch({ type: 'keysGone', ...scope, keys }),
    [dispatch],
  );
  const ops = useFileOps(accountId, bucket, { onKeysGone, onTreeChanged });

  const upload = (files: DroppedFile[], targetPrefix: string) => {
    if (accountId === null || bucket === null) return;
    tasks.upload({ accountId, bucket, prefix: targetPrefix, files });
  };

  const pick = (options: { multiple: true; folder?: true }) => {
    pickFiles(options)
      .then((picked) => {
        if (picked.files.length > 0) upload(picked.files, prefix);
        warnUnreadable(picked.unreadable, t);
      })
      .catch((error: unknown) =>
        notify.fromError(t('files.pickFailed'), { message: error instanceof Error ? error.message : String(error) }),
      );
  };

  const downloadMany = (keys: string[], conflict: DownloadConflictPolicy) => {
    if (accountId === null || bucket === null) return;
    const sizes = new Map(listing.entries.map((entry) => [entry.key, entry.size]));
    tasks.downloadMany({
      accountId,
      bucket,
      basePrefix: prefix,
      items: keys.map((key) => ({
        key,
        kind: key.endsWith('/') ? 'folder' : 'object',
        size: sizes.get(key) ?? undefined,
      })),
      conflict,
    });
  };

  const onAction = (action: FilesAction, keys: string[]) => {
    switch (action) {
      case 'refresh':
        listing.refresh();
        break;
      case 'bucketSettings':
        if (bucket !== null) dispatch({ type: 'openBucketSettings', bucket });
        break;
      case 'upload':
        pick({ multiple: true });
        break;
      case 'uploadFolder':
        pick({ multiple: true, folder: true });
        break;
      case 'newFolder':
        setDialog({ kind: 'newFolder' });
        break;
      case 'uploadLink':
        setDialog({ kind: 'uploadLink' });
        break;
      case 'rename':
        if (keys.length === 1) setDialog({ kind: 'rename', key: keys[0] });
        break;
      case 'move':
        if (keys.length > 0) setDialog({ kind: 'move', keys });
        break;
      case 'delete':
        void ops.remove(keys);
        break;
      case 'download':
        if (keys.length === 1 && !keys[0].endsWith('/')) {
          if (accountId !== null && bucket !== null) tasks.download({ accountId, bucket, key: keys[0] });
        } else if (keys.length > 0) {
          // A folder download picks its target folder inside `downloadMany`, so the conflict policy is asked first.
          setDialog({ kind: 'downloadConflict', keys });
        }
        break;
    }
  };

  return (
    <>
      <FilesView
        bucket={bucket}
        prefix={prefix}
        entries={listing.entries}
        state={listing.state}
        hasMore={listing.hasMore}
        loadingMore={listing.loadingMore}
        onEndReached={listing.loadMore}
        sort={sort}
        onSortChange={(next) => setScoped({ scope, value: next })}
        selectedKeys={nav.selectedKeys}
        onSelectedKeysChange={(keys) => dispatch({ type: 'select', keys })}
        onOpen={(entry) => dispatch({ type: 'open', key: entry.key })}
        onNavigate={(target) => dispatch({ type: 'prefix', prefix: target })}
        onDropFiles={upload}
        onUnreadableFiles={(paths) => warnUnreadable(paths, t)}
        onMove={(keys, target) => void ops.move(keys, target)}
        onAction={onAction}
        detail={detail}
      />
      {accountId !== null && bucket !== null && (
        <FileDialogs
          dialog={dialog}
          accountId={accountId}
          bucket={bucket}
          prefix={prefix}
          ops={ops}
          onClose={() => setDialog(null)}
          onKeysGone={onKeysGone}
          onTreeChanged={onTreeChanged}
          onDownloadMany={downloadMany}
        />
      )}
    </>
  );
}
