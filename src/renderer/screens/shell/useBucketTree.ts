import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import type { TreeNavRow } from '@noix-dev/brix-react';
import { useBuckets } from '../../hooks/useBuckets';
import { splitTreeKey } from '../../views/files/drag';
import { unwrap } from '../../lib/result';

/** Tree query key of one level: the folders directly under `prefix`. */
export const treeKey = (accountId: string | null, bucket: string, prefix: string) =>
  ['tree', accountId, bucket, prefix] as const;

/** `img/2024/` → `2024`. */
const folderLabel = (prefix: string) => prefix.replace(/\/$/, '').split('/').pop() ?? prefix;

interface Level {
  folders: string[];
  failed: boolean;
}

/**
 * Buckets and their lazily loaded folders as `TreeNavRow[]`. Bucket rows use the bucket name as key,
 * folder rows `bucket/prefix/`. A tree is navigation, not a listing: each level lists its first page only.
 */
export function useBucketTree(accountId: string | null) {
  const qc = useQueryClient();
  const buckets = useBuckets(accountId);
  // Tagged with the account; a switch drops every requested level (reset during render, no effect).
  const [requested, setRequested] = useState<{ accountId: string | null; keys: string[] }>({ accountId, keys: [] });
  if (requested.accountId !== accountId) setRequested({ accountId, keys: [] });
  // Levels cached for this account while it was last selected may be stale: list them again.
  useEffect(() => {
    void qc.invalidateQueries({ queryKey: ['tree', accountId] });
  }, [qc, accountId]);
  const keys = requested.accountId === accountId ? requested.keys : [];

  const levels = useQueries({
    queries: keys.map((key) => {
      const { bucket, prefix } = splitTreeKey(key);
      return {
        queryKey: treeKey(accountId, bucket, prefix),
        queryFn: async () =>
          unwrap(await window.s3.listObjects({ accountId: accountId!, bucket, prefix })).folders.map((f) => f.prefix),
        staleTime: Infinity,
      };
    }),
  });

  const loaded = useMemo(() => {
    const map = new Map<string, Level>();
    keys.forEach((key, i) => {
      const query = levels[i];
      if (query.data) map.set(key, { folders: query.data, failed: false });
      else if (query.isError && !query.isFetching) map.set(key, { folders: [], failed: true });
    });
    return map;
  }, [keys, levels]);

  const rows = useMemo(() => {
    const rowsOf = (parentKey: string | null, key: string, label: string): TreeNavRow[] => {
      const level = loaded.get(key);
      const row: TreeNavRow = { key, parentKey, label, unloaded: level === undefined || level.failed };
      if (level?.failed) row.loadError = true;
      const { bucket } = splitTreeKey(key);
      return [
        row,
        ...(level?.folders ?? []).flatMap((prefix) => rowsOf(key, `${bucket}/${prefix}`, folderLabel(prefix))),
      ];
    };
    return (buckets.data ?? []).flatMap((name) => rowsOf(null, name, name));
  }, [buckets.data, loaded]);

  const loadChildren = useCallback(
    (key: string) => {
      if (accountId === null) return;
      if (keys.includes(key)) {
        // Asked again for a level that failed: try again.
        const { bucket, prefix } = splitTreeKey(key);
        if (qc.getQueryState(treeKey(accountId, bucket, prefix))?.status === 'error') {
          void qc.refetchQueries({ queryKey: treeKey(accountId, bucket, prefix) });
        }
        return;
      }
      setRequested((prev) =>
        prev.accountId !== accountId || prev.keys.includes(key) ? prev : { accountId, keys: [...prev.keys, key] },
      );
    },
    [accountId, keys, qc],
  );

  const refresh = useCallback(
    (bucket: string, prefix: string) => {
      void qc.invalidateQueries({ queryKey: treeKey(accountId, bucket, prefix) });
    },
    [accountId, qc],
  );

  return { rows, loadChildren, refresh };
}
