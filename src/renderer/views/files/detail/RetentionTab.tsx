import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, ConfirmDialog, DescriptionList, FormField, SegmentedChoice } from '@noix-dev/brix-react';
import { DateTimePicker } from '@noix-dev/brix-react/date-time-picker';
import type { RetentionVM } from '../../types';
import { formatUtc } from './formatUtc';

interface Props {
  retention: RetentionVM;
  objectLockEnabled: boolean;
  onApply(r: { until: string }): void;
  onToggleLegalHold(): void;
}

/** The first day (UTC, `YYYY-MM-DD`) a new retention may end on: tomorrow, or the current end if later. */
function earliestDay(until: string | null): string {
  const tomorrow = new Date();
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const day = tomorrow.toISOString().slice(0, 10);
  const current = until?.slice(0, 10) ?? null;
  return current !== null && current > day ? current : day;
}

export function RetentionTab({ retention, objectLockEnabled, onApply, onToggleLegalHold }: Props) {
  const { t } = useTranslation();
  const [until, setUntil] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  if (!objectLockEnabled) {
    return <p className="text-muted-foreground pt-3 text-sm">{t('files.detail.retentionDisabled')}</p>;
  }

  const compliance = retention.mode === 'COMPLIANCE';
  const min = earliestDay(retention.until);
  // The picker refuses typed times before `min`; the check keeps a value from a stale `min` out too.
  const instant = until === null ? null : new Date(until).toISOString();
  const canApply = instant !== null && instant.slice(0, 10) >= min;

  const current = retention.mode
    ? t('files.retention.retentionUntil', { mode: retention.mode, date: formatUtc(retention.until) })
    : t('files.retention.none');

  return (
    <div className="flex flex-col gap-4 pt-3">
      <DescriptionList items={[{ label: t('files.detail.retentionCurrent'), value: current }]} layout="columns" />

      {!compliance && (
        <div className="flex flex-col gap-2">
          <FormField label={t('files.detail.retainUntil')}>
            {({ attrs }) => (
              <DateTimePicker
                {...attrs}
                value={until}
                onValueChange={setUntil}
                timeZone="UTC"
                min={min}
                className="w-full"
              />
            )}
          </FormField>
          <Button size="sm" className="self-start" disabled={!canApply} onClick={() => setAsking(true)}>
            {t('files.retention.apply')}
          </Button>
        </div>
      )}

      <FormField
        label={t('files.detail.legalHold')}
        note={retention.legalHold === null ? t('files.retention.unavailable') : undefined}
      >
        {() => (
          <SegmentedChoice
            groupLabel={t('files.detail.legalHold')}
            disabled={retention.legalHold === null}
            value={retention.legalHold ? 'on' : 'off'}
            options={[
              { value: 'off', label: t('files.retention.holdOff') },
              { value: 'on', label: t('files.retention.holdOn') },
            ]}
            onValueChange={(next) => {
              if ((next === 'on') !== (retention.legalHold === true)) onToggleLegalHold();
            }}
          />
        )}
      </FormField>

      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        tone="danger"
        title={t('files.retention.lockConfirm', { date: formatUtc(instant) })}
        confirmLabel={t('files.retention.applyRetention')}
        onConfirm={() => {
          if (instant !== null) onApply({ until: instant });
          setAsking(false);
          setUntil(null);
        }}
      />
    </div>
  );
}
