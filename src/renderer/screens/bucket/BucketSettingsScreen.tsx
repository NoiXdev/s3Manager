import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBucketVersioning } from '../../hooks/useBucketVersioning';
import { useCors } from '../../hooks/useCors';
import { useObjectLock } from '../../hooks/useObjectLock';
import { notify } from '../../lib/notify';
import { BucketSettingsView, type BucketSettingsTab } from '../../views/bucket/BucketSettingsView';
import { parseCorsJson, serializeCorsRules } from '../../views/bucket/corsJson';
import type { ObjectLockValue } from '../../views/bucket/ObjectLockTab';
import type { BucketVM, CorsRuleVM } from '../../views/types';
import type { CorsRule } from '../../../main/s3/cors';
import { tabStateOf } from '../tabState';

export interface BucketSettingsScreenProps {
  accountId: string;
  bucket: string;
  tab: BucketSettingsTab;
  onTabChange(tab: BucketSettingsTab): void;
  onBack(): void;
}

/** The CORS form state: edited rules, the editor mode and its JSON text. `source` is the data it was seeded from. */
interface Draft {
  rules: CorsRuleVM[];
  mode: 'form' | 'json';
  json: string;
  source: CorsRuleVM[] | null;
}

const NO_DRAFT: Draft = { rules: [], mode: 'form', json: '[]', source: null };
const NO_LOCK: ObjectLockValue = { mode: null, period: null, unit: 'Days' };

const VERSIONING = { Enabled: 'enabled', Suspended: 'suspended', Unversioned: 'unversioned' } as const;

function toRuleVM(rule: CorsRule): CorsRuleVM {
  const { allowedOrigins, allowedMethods, allowedHeaders, exposeHeaders, maxAgeSeconds, id } = rule;
  return { allowedOrigins, allowedMethods, allowedHeaders, exposeHeaders, maxAgeSeconds, id };
}

function seed(rules: CorsRuleVM[], mode: Draft['mode']): Draft {
  return { rules, mode, json: serializeCorsRules(rules), source: rules };
}

/** A bucket's CORS rules, versioning and Object Lock default. Remounts when the bucket changes, dropping the draft. */
export function BucketSettingsScreen(props: BucketSettingsScreenProps) {
  return <BucketSettings key={`${props.accountId}\u0000${props.bucket}`} {...props} />;
}

function BucketSettings({ accountId, bucket, tab, onTabChange, onBack }: BucketSettingsScreenProps) {
  const { t } = useTranslation();
  const cors = useCors(accountId, bucket);
  const { query: versioningQuery, setVersioning } = useBucketVersioning(accountId, bucket);
  const lock = useObjectLock(accountId, bucket);

  // The draft is only seeded from, and re-seeded on, a change of the stored rules (stable between
  // refetches that return the same data), so an unrelated re-render never resets an edit.
  const stored = useMemo<CorsRuleVM[] | null>(
    () => (cors.query.data ? cors.query.data.map(toRuleVM) : null),
    [cors.query.data],
  );
  const [draft, setDraft] = useState<Draft | null>(null);
  if (stored !== null && (draft === null || draft.source !== stored)) setDraft(seed(stored, draft?.mode ?? 'form'));
  const current = draft ?? NO_DRAFT;

  const jsonError = useMemo(() => {
    if (current.mode !== 'json') return null;
    const parsed = parseCorsJson(current.json);
    return parsed.ok ? null : parsed.error;
  }, [current.mode, current.json]);

  const bucketVM = useMemo<BucketVM>(
    () => ({
      name: bucket,
      objectLock: lock.query.data?.enabled ?? false,
      versioning: versioningQuery.data ? VERSIONING[versioningQuery.data.status] : 'unversioned',
    }),
    [bucket, lock.query.data, versioningQuery.data],
  );

  const objectLock = useMemo<ObjectLockValue>(() => {
    const retention = lock.query.data?.defaultRetention;
    if (!retention) return NO_LOCK;
    return retention.days !== null
      ? { mode: retention.mode, period: retention.days, unit: 'Days' }
      : { mode: retention.mode, period: retention.years, unit: 'Years' };
  }, [lock.query.data]);

  /** Runs one change: the success toast once it went through, the failure as an error toast. */
  const run = async (change: () => Promise<unknown>, done: string) => {
    try {
      await change();
      notify.success(done);
      return true;
    } catch (error) {
      notify.fromError(t('bucketSettings.saveFailed'), { message: error instanceof Error ? error.message : String(error) });
      return false;
    }
  };

  const corsStatus = tabStateOf(cors.query);

  return (
    <BucketSettingsView
      bucket={bucketVM}
      tab={tab}
      onTabChange={onTabChange}
      onBack={onBack}
      status={{ cors: corsStatus, versioning: tabStateOf(versioningQuery), objectLock: tabStateOf(lock.query) }}
      cors={{ rules: current.rules, mode: current.mode, json: current.json, jsonError }}
      onCorsChange={(next) => {
        // In JSON mode the rules follow the text while it parses, so switching back shows what was typed.
        const parsed = next.mode === 'json' ? parseCorsJson(next.json) : null;
        setDraft({ ...current, ...next, rules: parsed?.ok ? parsed.rules : next.rules });
      }}
      onCorsSave={() => {
        if (jsonError !== null) return;
        void run(() => cors.save.mutateAsync(current.rules.map((rule) => ({ ...rule, id: rule.id ?? null }))), t('cors.saved'));
      }}
      onCorsClear={() => {
        void run(async () => {
          await cors.clear.mutateAsync();
          setDraft(null); // re-seeds from what the bucket now holds
        }, t('cors.cleared'));
      }}
      versioningBusy={setVersioning.isPending}
      onVersioningChange={(next) =>
        void run(() => setVersioning.mutateAsync(next === 'enabled'), next === 'enabled' ? t('versioning.enabled') : t('versioning.suspended'))
      }
      objectLock={objectLock}
      onObjectLockSave={(v) =>
        void run(
          () =>
            lock.save.mutateAsync({
              mode: v.mode,
              days: v.unit === 'Days' ? v.period : null,
              years: v.unit === 'Years' ? v.period : null,
            }),
          t('objectLock.saved'),
        )
      }
      onObjectLockRemove={() => void run(() => lock.clear.mutateAsync(), t('objectLock.removed'))}
    />
  );
}
