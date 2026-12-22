import { useTranslation } from 'react-i18next';
import {
  Button,
  Callout,
  Input,
  PageHeader,
  ProgressBar,
  SegmentedChoice,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
} from '@noix-dev/brix-react';
import { formatBytes } from '../../lib/format';
import type {
  AccountVM,
  BucketVM,
  EndpointVM,
  SyncChange,
  SyncDirection,
  SyncPlanVM,
  SyncResultVM,
  SyncRunState,
  SyncTab,
} from '../types';

export type { SyncChange, SyncDirection, SyncPlanVM, SyncResultVM, SyncRunState, SyncTab } from '../types';


export interface SyncViewProps {
  tab: SyncTab;
  onTabChange(tab: SyncTab): void;
  source: EndpointVM;
  dest: EndpointVM;
  /** `endpoint` is the bucket side of a local sync (the destination when uploading, the source when downloading). */
  local: { dir: string | null; direction: SyncDirection; endpoint: EndpointVM };
  accounts: AccountVM[];
  bucketsFor(accountId: string): BucketVM[];
  validation: 'identical' | 'overlap' | null;
  plan: SyncPlanVM | null;
  planning: boolean;
  run: SyncRunState | null;
  result: SyncResultVM | null;
  on: {
    change(patch: SyncChange): void;
    chooseDir(): void;
    preview(): void;
    run(): void;
    cancel(): void;
  };
}

function EndpointFields({
  label,
  value,
  accounts,
  bucketsFor,
  disabled,
  onChange,
}: {
  label: string;
  value: EndpointVM;
  accounts: AccountVM[];
  bucketsFor(accountId: string): BucketVM[];
  disabled: boolean;
  onChange(next: EndpointVM): void;
}) {
  const { t } = useTranslation();
  const buckets = value.accountId ? bucketsFor(value.accountId) : [];
  return (
    <fieldset className="flex min-w-0 flex-col gap-3" disabled={disabled}>
      <legend className="pb-2 text-sm font-medium">{label}</legend>
      <Select
        value={value.accountId ?? undefined}
        disabled={disabled}
        onValueChange={(accountId) => {
          if (accountId !== value.accountId) onChange({ accountId, bucket: null, prefix: '' });
        }}
      >
        <SelectTrigger className="w-full" aria-label={t('sync.endpoint.accountAria', { label })}>
          <SelectValue placeholder={t('sync.endpoint.selectAccount')} />
        </SelectTrigger>
        <SelectContent>
          {accounts.map((account) => (
            <SelectItem key={account.id} value={account.id}>
              {account.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        key={value.accountId ?? 'none'}
        value={value.bucket ?? undefined}
        disabled={disabled || value.accountId === null}
        onValueChange={(bucket) => {
          if (bucket !== value.bucket) onChange({ ...value, bucket, prefix: '' });
        }}
      >
        <SelectTrigger className="w-full" aria-label={t('sync.endpoint.bucketAria', { label })}>
          <SelectValue placeholder={t('sync.endpoint.selectBucket')} />
        </SelectTrigger>
        <SelectContent>
          {buckets.map((bucket) => (
            <SelectItem key={bucket.name} value={bucket.name}>
              {bucket.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        aria-label={t('sync.endpoint.prefixAria', { label })}
        placeholder={t('sync.endpoint.prefixPlaceholder')}
        value={value.prefix}
        disabled={disabled}
        onValueChange={(prefix) => onChange({ ...value, prefix })}
      />
    </fieldset>
  );
}

/** Bucket → bucket and local ↔ bucket sync: endpoints, preview plan, a running copy and its result. */
export function SyncView(props: SyncViewProps) {
  const { t } = useTranslation();
  const { tab, local, plan, run, result, on } = props;
  const running = run !== null;
  const endpointsComplete = (e: EndpointVM) => e.accountId !== null && e.bucket !== null;
  const ready =
    tab === 'bucket'
      ? endpointsComplete(props.source) && endpointsComplete(props.dest)
      : local.dir !== null && endpointsComplete(local.endpoint);
  const validation = tab === 'bucket' ? props.validation : null;
  const canPreview = ready && validation === null && !props.planning && !running;
  const canRun = plan !== null && plan.toCopy > 0 && validation === null && !running;

  const resultTone = result ? (result.failed > 0 ? 'danger' : result.canceled ? 'warning' : 'success') : null;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto">
      <PageHeader title={t('nav.sync')} />
      <div className="flex max-w-3xl flex-col gap-4 px-4 pb-6">
        <Tabs
          listLabel={t('nav.sync')}
          items={[
            { value: 'bucket', label: t('sync.tabBucket') },
            { value: 'local', label: t('sync.tabLocal') },
          ]}
          value={tab}
          // Brix Tabs has no per-item `disabled` (NoiXdev/noix-brix#167), so the controlled value refuses to move during a run.
          onValueChange={(next) => {
            if (!running) props.onTabChange(next as SyncTab);
          }}
          panels={{
            bucket: (
              <div className="grid grid-cols-1 gap-6 pt-3 sm:grid-cols-2">
                <EndpointFields
                  label={t('sync.source')}
                  value={props.source}
                  accounts={props.accounts}
                  bucketsFor={props.bucketsFor}
                  disabled={running}
                  onChange={(source) => on.change({ source })}
                />
                <EndpointFields
                  label={t('sync.destination')}
                  value={props.dest}
                  accounts={props.accounts}
                  bucketsFor={props.bucketsFor}
                  disabled={running}
                  onChange={(dest) => on.change({ dest })}
                />
              </div>
            ),
            local: (
              <div className="flex flex-col gap-4 pt-3">
                <SegmentedChoice
                  groupLabel={t('sync.tabLocal')}
                  value={local.direction}
                  options={[
                    { value: 'upload', label: t('sync.upload'), disabled: running },
                    { value: 'download', label: t('sync.download'), disabled: running },
                  ]}
                  onValueChange={(direction) => on.change({ direction: direction as SyncDirection })}
                />
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  <div className="flex min-w-0 flex-col gap-3">
                    <span className="pb-2 text-sm font-medium">{t('sync.localFolder')}</span>
                    <div>
                      <Button variant="outline" disabled={running} onClick={on.chooseDir}>
                        {t('sync.folder.choose')}
                      </Button>
                    </div>
                    <p className="text-muted-foreground truncate font-mono text-xs" title={local.dir ?? undefined}>
                      {local.dir ?? t('sync.folder.none')}
                    </p>
                  </div>
                  <EndpointFields
                    label={t('sync.bucket')}
                    value={local.endpoint}
                    accounts={props.accounts}
                    bucketsFor={props.bucketsFor}
                    disabled={running}
                    onChange={(localEndpoint) => on.change({ localEndpoint })}
                  />
                </div>
              </div>
            ),
          }}
        />

        {validation && <Callout tone="warning">{t(validation === 'identical' ? 'sync.identical' : 'sync.overlap')}</Callout>}

        <div className="flex gap-2">
          <Button disabled={!canPreview} onClick={on.preview}>
            {t('sync.preview')}
          </Button>
          <Button variant="default" disabled={!canRun} onClick={on.run}>
            {t('sync.runSync')}
          </Button>
          {running && (
            <Button variant="outline" onClick={on.cancel}>
              {t('common.cancel')}
            </Button>
          )}
        </div>

        {props.planning && <p className="text-muted-foreground text-sm">{t('sync.computingPlan')}</p>}

        {plan && !running && !props.planning && (
          <Callout tone={plan.toCopy === 0 ? 'neutral' : 'info'}>
            {plan.toCopy === 0
              ? t('sync.alreadyInSync', { count: plan.upToDate })
              : t('sync.planSummary', { toCopy: plan.toCopy, upToDate: plan.upToDate, bytes: formatBytes(plan.bytes) })}
            {plan.sample.length > 0 && (
              <ul className="mt-2 max-h-40 overflow-auto text-xs">
                {plan.sample.map((op) => (
                  <li key={op.relKey} className="flex gap-2">
                    <span className="min-w-0 truncate font-mono" title={op.relKey}>
                      {op.relKey}
                    </span>
                    <span className="text-muted-foreground shrink-0">{t(`sync.reason.${op.reason}`)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Callout>
        )}

        {run && (
          <div className="flex flex-col gap-1">
            {run.phase === 'listing' ? (
              <ProgressBar value={null} label={t('sync.status.listing')} readoutPosition="none" />
            ) : (
              <>
                <ProgressBar
                  value={run.copied}
                  max={run.total}
                  label={t('sync.progress', {
                    copied: run.copied,
                    total: run.total,
                    bytesCopied: formatBytes(run.bytesCopied),
                    bytesTotal: formatBytes(run.bytesTotal),
                  })}
                  readoutPosition="none"
                />
                {run.currentKey && (
                  <p className="text-muted-foreground truncate font-mono text-xs" title={run.currentKey}>
                    {run.currentKey}
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {result && resultTone && !running && (
          <Callout tone={resultTone}>
            {result.canceled ? t('sync.resultCanceledPrefix') : ''}
            {t('sync.resultCopied', { count: result.copied, bytes: formatBytes(result.bytes) })}
            {result.failed > 0 ? t('sync.resultFailedSuffix', { count: result.failed }) : ''}
            {result.failures && result.failures.length > 0 && (
              <ul className="mt-2 max-h-40 overflow-auto text-xs">
                {result.failures.map((f) => (
                  <li key={f.key} className="flex gap-2">
                    <span className="min-w-0 truncate font-mono" title={f.key}>
                      {f.key}
                    </span>
                    <span className="text-muted-foreground shrink-0">{`${f.code}: ${f.message}`}</span>
                  </li>
                ))}
              </ul>
            )}
          </Callout>
        )}
      </div>
    </div>
  );
}
