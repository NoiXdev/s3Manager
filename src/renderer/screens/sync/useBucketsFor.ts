import { useEffect, useRef } from 'react';
import { useQueries } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { bucketsKey } from '../../hooks/useBuckets';
import { notify } from '../../lib/notify';
import { unwrap } from '../../lib/result';
import type { BucketVM } from '../../views/types';

/**
 * The buckets of each given account, for the endpoint pickers. A failed list is reported once with a
 * toast (the picker then simply has no buckets to offer).
 */
export function useBucketsFor(accountIds: (string | null)[]): (accountId: string) => BucketVM[] {
  const { t } = useTranslation();
  const ids = [...new Set(accountIds.filter((id): id is string => id !== null))].sort();
  const queries = useQueries({
    queries: ids.map((id) => ({
      queryKey: bucketsKey(id),
      queryFn: async () => unwrap(await window.s3.listBuckets(id)),
    })),
  });

  const reported = useRef(new Set<string>());
  useEffect(() => {
    queries.forEach((q, i) => {
      const mark = `${ids[i]}:${q.errorUpdatedAt}`;
      if (!q.isError || reported.current.has(mark)) return;
      reported.current.add(mark);
      notify.fromError(t('sync.bucketsFailed'), { message: (q.error as Error).message });
    });
  });

  const byAccount = new Map(ids.map((id, i) => [id, queries[i].data ?? []] as const));
  return (accountId) =>
    (byAccount.get(accountId) ?? []).map((name) => ({ name, objectLock: false, versioning: 'unversioned' as const }));
}
