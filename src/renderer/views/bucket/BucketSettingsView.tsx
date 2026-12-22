import { useTranslation } from 'react-i18next';
import { FiArrowLeft } from 'react-icons/fi';
import { Button, PageHeader, Tabs } from '@noix-dev/brix-react';
import type { BucketVM } from '../types';
import { TabGate, type TabState } from '../shared/TabGate';
import { CorsTab, type CorsDraft } from './CorsTab';
import { ObjectLockTab, type ObjectLockValue } from './ObjectLockTab';
import { VersioningTab } from './VersioningTab';

export type BucketSettingsTab = 'cors' | 'versioning' | 'objectLock';

export interface BucketSettingsProps {
  bucket: BucketVM;
  tab: BucketSettingsTab;
  onTabChange(tab: BucketSettingsTab): void;
  onBack(): void;
  cors: CorsDraft;
  onCorsChange: React.ComponentProps<typeof CorsTab>['onChange'];
  onCorsSave(): void;
  onCorsClear(): void;
  onVersioningChange(next: 'enabled' | 'suspended'): void;
  /** A versioning change is in flight. */
  versioningBusy?: boolean;
  objectLock: ObjectLockValue;
  onObjectLockSave: React.ComponentProps<typeof ObjectLockTab>['onSave'];
  onObjectLockRemove(): void;
  /** Whether each tab's data was read; only `ready` tabs show their form. Default: all ready. */
  status?: Record<BucketSettingsTab, TabState>;
}

const ALL_READY: Record<BucketSettingsTab, TabState> = {
  cors: { state: 'ready' },
  versioning: { state: 'ready' },
  objectLock: { state: 'ready' },
};

const TABS: BucketSettingsTab[] = ['cors', 'versioning', 'objectLock'];

/**
 * A bucket's CORS rules, versioning and Object Lock default. The CORS draft is the parent's;
 * the Object Lock form keeps its own draft, re-seeded whenever the bucket or `objectLock` changes.
 */
export function BucketSettingsView(props: BucketSettingsProps) {
  const { t } = useTranslation();
  const { bucket } = props;
  const status = props.status ?? ALL_READY;
  const labels: Record<BucketSettingsTab, string> = {
    cors: t('cors.title'),
    versioning: t('versioning.title'),
    objectLock: t('objectLock.title'),
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto">
      <PageHeader
        title={t('bucketSettings.title', { bucket: bucket.name })}
        back={
          <Button size="sm" variant="ghost" className="mb-1.5" onClick={props.onBack}>
            <FiArrowLeft aria-hidden />
            {t('bucketSettings.back')}
          </Button>
        }
      />
      <div className="px-4 pb-6">
        <Tabs
          listLabel={t('bucketSettings.tabsLabel')}
          items={TABS.map((value) => ({ value, label: labels[value] }))}
          value={props.tab}
          onValueChange={(next) => props.onTabChange(next as BucketSettingsTab)}
          panels={{
            cors: (
              <TabGate status={status.cors}>
                <CorsTab cors={props.cors} onChange={props.onCorsChange} onSave={props.onCorsSave} onClear={props.onCorsClear} />
              </TabGate>
            ),
            versioning: (
              <TabGate status={status.versioning}>
                <VersioningTab status={bucket.versioning} onChange={props.onVersioningChange} busy={props.versioningBusy} />
              </TabGate>
            ),
            objectLock: (
              <TabGate status={status.objectLock}>
                <ObjectLockTab
                  key={`${bucket.name}:${props.objectLock.mode}:${props.objectLock.period}:${props.objectLock.unit}`}
                  enabled={bucket.objectLock}
                  value={props.objectLock}
                  onSave={props.onObjectLockSave}
                  onRemove={props.onObjectLockRemove}
                />
              </TabGate>
            ),
          }}
        />
      </div>
    </div>
  );
}
