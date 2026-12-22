import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { unwrap } from '../lib/result';
import { objectMetadataKey, objectVisibilityKey } from './useObjectDetails';
import { editableMetadataKey } from './useObjectMetadataEditor';

export function objectVersionsKey(accountId: string | null, bucket: string | null, objectKey: string | null) {
  return ['objectVersions', accountId, bucket, objectKey] as const;
}

export function useObjectVersions(accountId: string | null, bucket: string | null, objectKey: string | null) {
  const qc = useQueryClient();
  const enabled = accountId !== null && bucket !== null && objectKey !== null;
  // A restore or delete changes the current version: the head (size, ETag), its metadata and its ACL-based
  // visibility follow it. With no version left the head answers NotFound, and the detail panel closes.
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: objectVersionsKey(accountId, bucket, objectKey) });
    void qc.invalidateQueries({ queryKey: ['objects', accountId, bucket] });
    void qc.invalidateQueries({ queryKey: objectMetadataKey(accountId, bucket, objectKey) });
    void qc.invalidateQueries({ queryKey: editableMetadataKey(accountId, bucket, objectKey) });
    void qc.invalidateQueries({ queryKey: objectVisibilityKey(accountId, bucket, objectKey) });
  };

  const query = useQuery({
    queryKey: objectVersionsKey(accountId, bucket, objectKey),
    enabled,
    queryFn: async () => unwrap(await window.s3.listObjectVersions({ accountId: accountId!, bucket: bucket!, key: objectKey! })),
  });

  const restore = useMutation({
    mutationFn: async (versionId: string) =>
      unwrap(await window.s3.restoreObjectVersion({ accountId: accountId!, bucket: bucket!, key: objectKey!, versionId })),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: async (versionId: string) =>
      unwrap(await window.s3.deleteObjectVersion({ accountId: accountId!, bucket: bucket!, key: objectKey!, versionId })),
    onSuccess: invalidate,
  });
  const removeMarker = useMutation({
    mutationFn: async (versionId: string) =>
      unwrap(await window.s3.removeDeleteMarker({ accountId: accountId!, bucket: bucket!, key: objectKey!, versionId })),
    onSuccess: invalidate,
  });

  return { query, restore, remove, removeMarker };
}
