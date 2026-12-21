import { useTranslation } from 'react-i18next';
import { FiX } from 'react-icons/fi';
import { Button, Tabs } from '@noix-dev/brix-react';
import type { GrantVM, MetadataVM, ObjectVM, RetentionVM, VersionVM } from '../types';
import { DetailsTab } from './detail/DetailsTab';
import { MetadataTab } from './detail/MetadataTab';
import { PermissionsTab } from './detail/PermissionsTab';
import { RetentionTab } from './detail/RetentionTab';
import { TabGate } from './detail/TabGate';
import { VersionsTab } from './detail/VersionsTab';

/** Whether a tab's data has been read; only `ready` tabs offer their form or actions. */
export type TabState = { state: 'loading' } | { state: 'ready' } | { state: 'error'; message?: string };
export type DetailStatus = Record<'versions' | 'permissions' | 'metadata' | 'retention', TabState>;

export type DetailTab = 'details' | 'versions' | 'permissions' | 'metadata' | 'retention';

export interface ObjectDetailProps {
  object: ObjectVM;
  tab: DetailTab;
  onTabChange(tab: DetailTab): void;
  versions: VersionVM[];
  grants: GrantVM[];
  metadata: MetadataVM;
  retention: RetentionVM;
  objectLockEnabled: boolean;
  /** Per tab: a tab that is loading or failed shows that instead of its form, so nothing is saved over unread data. */
  status: DetailStatus;
  on: {
    download(): void;
    copyUrl(): void;
    togglePublic(): void;
    restoreVersion(id: string): void;
    deleteVersion(id: string): void;
    downloadVersion(id: string): void;
    saveGrants(grants: GrantVM[]): void;
    saveMetadata(metadata: MetadataVM): void;
    applyRetention(r: { until: string }): void;
    toggleLegalHold(): void;
    close(): void;
  };
}

const TABS: DetailTab[] = ['details', 'versions', 'permissions', 'metadata', 'retention'];

/**
 * One object's detail: header, then five tabs. It sizes to its content and never scrolls itself;
 * the column it sits in does. Drafts (metadata, grants) are the tabs' own, kept while another tab
 * shows, and dropped when another object is shown (the body is keyed by the object's key).
 * Phase 2 must hand `grants`, `metadata` and `retention` in as stable references: a new reference
 * replaces the draft with it.
 */
export function ObjectDetailView(props: ObjectDetailProps) {
  return <DetailBody key={props.object.key} {...props} />;
}

function DetailBody({
  object,
  tab,
  onTabChange,
  versions,
  grants,
  metadata,
  retention,
  objectLockEnabled,
  status,
  on,
}: ObjectDetailProps) {
  const { t } = useTranslation();
  const labels: Record<DetailTab, string> = {
    details: t('files.detail.tabDetails'),
    versions: t('files.detail.tabVersions'),
    permissions: t('files.detail.tabPermissions'),
    metadata: t('files.detail.tabMetadata'),
    retention: t('files.detail.tabRetention'),
  };

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex items-start gap-2">
        <h2 className="min-w-0 flex-1 text-base font-semibold break-words" title={object.key}>
          {object.name}
        </h2>
        <Button size="icon-sm" variant="ghost" aria-label={t('common.close')} onClick={on.close}>
          <FiX aria-hidden />
        </Button>
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={on.download}>
          {t('files.metadata.download')}
        </Button>
        <Button size="sm" variant="outline" onClick={on.copyUrl}>
          {t('files.metadata.copyUrl')}
        </Button>
      </div>
      <Tabs
        listLabel={t('files.detail.tabsLabel')}
        items={TABS.map((value) => ({ value, label: labels[value] }))}
        value={tab}
        onValueChange={(next) => onTabChange(next as DetailTab)}
        forceMount
        overflow="wrap"
        panels={{
          details: <DetailsTab object={object} onTogglePublic={on.togglePublic} />,
          versions: (
            <TabGate status={status.versions}>
              <VersionsTab name={object.name} versions={versions} onRestore={on.restoreVersion} onDownload={on.downloadVersion} onDelete={on.deleteVersion} />
            </TabGate>
          ),
          permissions: (
            <TabGate status={status.permissions}>
              <PermissionsTab grants={grants} onSave={on.saveGrants} />
            </TabGate>
          ),
          metadata: (
            <TabGate status={status.metadata}>
              <MetadataTab metadata={metadata} onSave={on.saveMetadata} />
            </TabGate>
          ),
          // With Object Lock off the tab is the inert note, whatever was read.
          retention: (
            <TabGate status={objectLockEnabled ? status.retention : { state: 'ready' }}>
              <RetentionTab
                retention={retention}
                objectLockEnabled={objectLockEnabled}
                onApply={on.applyRetention}
                onToggleLegalHold={on.toggleLegalHold}
              />
            </TabGate>
          ),
        }}
      />
    </div>
  );
}
