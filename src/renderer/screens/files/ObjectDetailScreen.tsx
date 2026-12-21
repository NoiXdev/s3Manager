import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Spinner } from '@noix-dev/brix-react';
import { useObjectAcl } from '../../hooks/useObjectAcl';
import { useObjectDetails } from '../../hooks/useObjectDetails';
import { useObjectLock } from '../../hooks/useObjectLock';
import { useObjectMetadataEditor } from '../../hooks/useObjectMetadataEditor';
import { useObjectRetention } from '../../hooks/useObjectRetention';
import { useObjectVersions } from '../../hooks/useObjectVersions';
import { useSettings } from '../../hooks/useSettings';
import { notify } from '../../lib/notify';
import { errorCode } from '../../lib/result';
import { useTasks } from '../../tasks/TasksProvider';
import { ObjectDetailView, type DetailStatus, type DetailTab, type TabState } from '../../views/files/ObjectDetailView';
import type { GrantVM, MetadataVM, RetentionVM, VersionVM } from '../../views/types';
import {
  fromGrantVMs,
  fromMetadataVM,
  toGrantVMs,
  toMetadataVM,
  toObjectVM,
  toRetentionVM,
  toVersionVMs,
} from './detailMappers';

export interface ObjectDetailScreenProps {
  accountId: string;
  bucket: string;
  objectKey: string;
  tab: DetailTab;
  onTabChange(tab: DetailTab): void;
  onClose(): void;
}

// Stable stand-ins while a query has not answered: the view's drafts restart when a reference changes.
const NO_VERSIONS: VersionVM[] = [];
const NO_GRANTS: GrantVM[] = [];
const NO_METADATA: MetadataVM = { contentType: '', cacheControl: '', contentDisposition: '', custom: [] };
const NO_RETENTION: RetentionVM = { mode: null, until: null, legalHold: null };

/** Heads that mean the object is gone (deleted or moved elsewhere while the panel was open). */
const GONE = new Set(['NotFound', 'NoSuchKey']);

/** Data wins over a later failed refetch: it was read, and is still what the forms edit. */
function stateOf(query: { data: unknown; isError: boolean; error: unknown }): TabState {
  if (query.data !== undefined) return { state: 'ready' };
  return query.isError ? { state: 'error', message: (query.error as Error).message } : { state: 'loading' };
}

export function ObjectDetailScreen({ accountId, bucket, objectKey, tab, onTabChange, onClose }: ObjectDetailScreenProps) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const tasks = useTasks();
  const { settings } = useSettings();
  const { metadata: head, visibility, setVisibility } = useObjectDetails(accountId, bucket, objectKey);
  const { acl, save: saveAcl } = useObjectAcl(accountId, bucket, objectKey);
  const { editable, update } = useObjectMetadataEditor(accountId, bucket, objectKey);
  const { retention, legalHold, setRetention, setLegalHold } = useObjectRetention(accountId, bucket, objectKey);
  const { query: versionsQuery, restore, remove, removeMarker } = useObjectVersions(accountId, bucket, objectKey);
  const lock = useObjectLock(accountId, bucket);

  const gone = head.isError && GONE.has(errorCode(head.error) ?? '');
  useEffect(() => {
    if (gone) onClose();
  }, [gone, onClose]);

  const object = useMemo(
    () => (head.data ? toObjectVM(objectKey, head.data, visibility.data) : null),
    [head.data, visibility.data, objectKey],
  );
  const versions = useMemo(() => (versionsQuery.data ? toVersionVMs(versionsQuery.data) : NO_VERSIONS), [versionsQuery.data]);
  const grants = useMemo(() => (acl.data ? toGrantVMs(acl.data) : NO_GRANTS), [acl.data]);
  const metadata = useMemo(() => (editable.data ? toMetadataVM(editable.data) : NO_METADATA), [editable.data]);
  const retentionVM = useMemo(
    () => (retention.data || legalHold.data ? toRetentionVM(retention.data, legalHold.data) : NO_RETENTION),
    [retention.data, legalHold.data],
  );

  const status: DetailStatus = {
    versions: stateOf(versionsQuery),
    permissions: stateOf(acl),
    metadata: stateOf(editable),
    retention: stateOf(retention),
  };

  /** Runs one change: the success toast after it went through, the failure as an error toast. */
  const run = async (change: () => Promise<unknown>, done: string, failed = t('files.detail.actionFailed')) => {
    try {
      await change();
      notify.success(done);
    } catch (error) {
      notify.fromError(failed, { message: error instanceof Error ? error.message : String(error) });
    }
  };

  const copyUrl = async () => {
    try {
      const expiresIn = settings.data?.presignExpirySeconds ?? 3600;
      const result = await window.s3.presignGet({ accountId, bucket, key: objectKey, expiresIn });
      if (!result.ok) {
        notify.fromError(t('files.detail.copyFailed'), result.error);
        return;
      }
      await navigator.clipboard.writeText(result.data);
      notify.success(t('files.detail.urlCopied'));
    } catch (error) {
      notify.fromError(t('files.detail.copyFailed'), { message: error instanceof Error ? error.message : String(error) });
    }
  };

  if (head.isError && !gone) {
    return (
      <div className="flex flex-col gap-3 p-4">
        <p role="alert" className="text-destructive text-sm break-words">
          {(head.error as Error).message}
        </p>
        <Button size="sm" variant="outline" className="self-start" onClick={onClose}>
          {t('common.close')}
        </Button>
      </div>
    );
  }
  if (object === null) {
    return (
      <p role="status" className="text-muted-foreground flex items-center justify-center gap-2 p-6 text-sm">
        <Spinner />
        {t('common.loading')}
      </p>
    );
  }

  return (
    <ObjectDetailView
      object={object}
      tab={tab}
      onTabChange={onTabChange}
      versions={versions}
      grants={grants}
      metadata={metadata}
      retention={retentionVM}
      objectLockEnabled={lock.query.data?.enabled ?? false}
      status={status}
      on={{
        download: () => tasks.download({ accountId, bucket, key: objectKey }),
        copyUrl: () => void copyUrl(),
        togglePublic: () => {
          const next = object.public ? 'private' : 'public';
          void run(
            () => setVisibility.mutateAsync(next),
            next === 'public' ? t('files.metadata.madePublic') : t('files.metadata.madePrivate'),
          );
        },
        downloadVersion: (versionId) => tasks.download({ accountId, bucket, key: objectKey, versionId }),
        restoreVersion: (id) => void run(() => restore.mutateAsync(id), t('versioning.restored')),
        // The view asks the same question for a delete marker; it has its own call.
        deleteVersion: (id) => {
          if (versions.find((v) => v.id === id)?.deleteMarker) {
            void run(() => removeMarker.mutateAsync(id), t('versioning.markerRemoved'));
          } else {
            void run(() => remove.mutateAsync(id), t('versioning.deletedVersion'));
          }
        },
        saveGrants: (next) => {
          if (!acl.data) return;
          void run(
            () => saveAcl.mutateAsync({ owner: acl.data.owner, grants: fromGrantVMs(next) }),
            t('files.permissions.saved'),
          );
        },
        saveMetadata: (next) =>
          void run(async () => {
            await update.mutateAsync(fromMetadataVM(next));
            // The rewrite changes ETag and last-modified, which the listing shows too.
            await qc.invalidateQueries({ queryKey: ['objects', accountId, bucket] });
          }, t('files.metadataDialog.saved')),
        applyRetention: ({ until }) =>
          void run(() => setRetention.mutateAsync({ retainUntil: until }), t('files.retention.retentionUpdated')),
        toggleLegalHold: () => {
          const next = legalHold.data === 'ON' ? 'OFF' : 'ON';
          void run(
            () => setLegalHold.mutateAsync(next),
            next === 'ON' ? t('files.retention.holdOnToast') : t('files.retention.holdOffToast'),
          );
        },
        close: onClose,
      }}
    />
  );
}
