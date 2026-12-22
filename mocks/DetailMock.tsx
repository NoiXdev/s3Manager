import { useState } from 'react';
import { ObjectDetailView, type DetailStatus, type DetailTab } from '../src/renderer/views/files/ObjectDetailView';
import type { BucketVM, EntryVM, GrantVM, MetadataVM, RetentionVM } from '../src/renderer/views/types';
import { grantsOf, metadataOf, objectDetail, retentionOf, versionsOf } from './fixtures';

const READY: DetailStatus = {
  versions: { state: 'ready' },
  permissions: { state: 'ready' },
  metadata: { state: 'ready' },
  retention: { state: 'ready' },
};

/**
 * One object's detail with fixture data and local state, so the tabs can be clicked through. Saves
 * come back as new values like phase 2's refetch will. Keyed by the object's key by its parent.
 */
export function DetailMock({
  entry,
  bucket,
  initialTab = 'details',
  onClose,
}: {
  entry: EntryVM;
  bucket: BucketVM | null;
  /** The tab it opens on (the URL may name one). */
  initialTab?: DetailTab;
  onClose(): void;
}) {
  const [tab, setTab] = useState<DetailTab>(initialTab);
  const [object, setObject] = useState(() => objectDetail(entry));
  const [versions, setVersions] = useState(() => versionsOf(entry));
  const [grants, setGrants] = useState<GrantVM[]>(() => grantsOf(entry));
  const [metadata, setMetadata] = useState<MetadataVM>(() => metadataOf(entry));
  const [retention, setRetention] = useState<RetentionVM>(() => retentionOf(entry));

  return (
    <ObjectDetailView
      object={object}
      tab={tab}
      onTabChange={setTab}
      versions={versions}
      grants={grants}
      metadata={metadata}
      retention={retention}
      objectLockEnabled={bucket?.objectLock ?? false}
      status={READY}
      on={{
        download: () => console.info('[mock] download', entry.key),
        copyUrl: () => console.info('[mock] copy url', entry.key),
        togglePublic: () => setObject((prev) => ({ ...prev, public: prev.public === null ? null : !prev.public })),
        downloadVersion: (id) => console.info('[mock] download version', id),
        restoreVersion: (id) => console.info('[mock] restore version', id),
        deleteVersion: (id) => setVersions((prev) => prev.filter((v) => v.id !== id)),
        saveGrants: (next) => setGrants(next),
        saveMetadata: (next) => setMetadata(next),
        applyRetention: ({ until }) =>
          setRetention((prev) => ({ ...prev, mode: prev.mode ?? 'GOVERNANCE', until })),
        toggleLegalHold: () =>
          setRetention((prev) => ({ ...prev, legalHold: prev.legalHold === null ? null : !prev.legalHold })),
        close: onClose,
      }}
    />
  );
}
