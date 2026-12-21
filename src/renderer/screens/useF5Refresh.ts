import { useEffect, useRef } from 'react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import type { NavState } from '../navigation';
import { accountsKey } from '../hooks/useAccounts';
import { bucketsKey } from '../hooks/useBuckets';
import { bucketVersioningKey } from '../hooks/useBucketVersioning';
import { corsKey } from '../hooks/useCors';
import { objectAclKey } from '../hooks/useObjectAcl';
import { objectMetadataKey, objectVisibilityKey } from '../hooks/useObjectDetails';
import { objectLockKey } from '../hooks/useObjectLock';
import { editableMetadataKey } from '../hooks/useObjectMetadataEditor';
import { objectLegalHoldKey, objectRetentionKey } from '../hooks/useObjectRetention';
import { objectsKey } from '../hooks/useObjects';
import { objectVersionsKey } from '../hooks/useObjectVersions';
import { treeKey } from './shell/useBucketTree';

/** Query keys to refetch when the user presses F5 on the current screen. Keys of a missing account/bucket are left out. */
export function refreshKeys(nav: NavState): QueryKey[] {
  const { section, accountId, bucket, prefix, openKey } = nav;
  switch (section) {
    case 'files': {
      if (accountId === null) return [];
      if (bucket === null) return [bucketsKey(accountId)];
      const keys: QueryKey[] = [
        objectsKey(accountId, bucket, prefix),
        bucketsKey(accountId),
        treeKey(accountId, bucket, prefix),
      ];
      if (openKey !== null) {
        keys.push(
          objectMetadataKey(accountId, bucket, openKey),
          objectVisibilityKey(accountId, bucket, openKey),
          objectVersionsKey(accountId, bucket, openKey),
          objectAclKey(accountId, bucket, openKey),
          editableMetadataKey(accountId, bucket, openKey),
          objectRetentionKey(accountId, bucket, openKey),
          objectLegalHoldKey(accountId, bucket, openKey),
          objectLockKey(accountId, bucket),
        );
      }
      return keys;
    }
    case 'bucketSettings':
      if (accountId === null || bucket === null) return [];
      return [corsKey(accountId, bucket), bucketVersioningKey(accountId, bucket), objectLockKey(accountId, bucket)];
    case 'dashboard':
    case 'sync':
      return [accountsKey, ['buckets']];
    case 'accounts':
      return [accountsKey];
    case 'settings':
      return [['settings'], ['appInfo']];
  }
}

const dialogOpen = () => document.querySelector('[role="dialog"], [role="alertdialog"]') !== null;

/** F5 refetches the current screen's data instead of reloading the whole window. */
export function useF5Refresh(nav: NavState): void {
  const qc = useQueryClient();
  const navRef = useRef(nav);
  navRef.current = nav;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'F5') return;
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.repeat) return;
      if (dialogOpen()) return;
      event.preventDefault();
      for (const queryKey of refreshKeys(navRef.current)) void qc.invalidateQueries({ queryKey });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [qc]);
}
