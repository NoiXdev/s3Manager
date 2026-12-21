import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Callout, ConfirmDialog, FormField, Input, SegmentedChoice } from '@noix-dev/brix-react';

export interface ObjectLockValue {
  mode: 'GOVERNANCE' | 'COMPLIANCE' | null;
  period: number | null;
  unit: 'Days' | 'Years';
}

interface Props {
  enabled: boolean;
  value: ObjectLockValue;
  onSave(v: { mode: 'GOVERNANCE' | 'COMPLIANCE'; period: number; unit: 'Days' | 'Years' }): void;
  onRemove(): void;
}

export function ObjectLockTab({ enabled, value, onSave, onRemove }: Props) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'GOVERNANCE' | 'COMPLIANCE'>(value.mode ?? 'GOVERNANCE');
  const [period, setPeriod] = useState(value.period === null ? '' : String(value.period));
  const [unit, setUnit] = useState(value.unit);
  const [removing, setRemoving] = useState(false);

  if (!enabled) {
    return (
      <div className="pt-3">
        <Callout tone="info">{t('objectLock.notEnabled')}</Callout>
      </div>
    );
  }

  const n = Number(period);
  const valid = period.trim() !== '' && Number.isInteger(n) && n > 0;

  return (
    <div className="flex max-w-lg flex-col gap-4 pt-3">
      <p className="text-muted-foreground text-sm">{t('objectLock.defaultRetention')}</p>
      <FormField label={t('objectLock.mode')}>
        {() => (
          <SegmentedChoice
            groupLabel={t('objectLock.modeAria')}
            value={mode}
            options={[
              { value: 'GOVERNANCE', label: t('objectLock.modeGovernance') },
              { value: 'COMPLIANCE', label: t('objectLock.modeCompliance') },
            ]}
            onValueChange={(next) => setMode(next as typeof mode)}
          />
        )}
      </FormField>
      <div className="flex items-end gap-4">
        <FormField label={t('objectLock.period')}>
          {({ attrs }) => (
            <Input
              {...attrs}
              type="number"
              min={1}
              className="w-28"
              value={period}
              onValueChange={setPeriod}
            />
          )}
        </FormField>
        <FormField label={t('objectLock.unit')}>
          {() => (
            <SegmentedChoice
              groupLabel={t('objectLock.unitAria')}
              value={unit}
              options={[
                { value: 'Days', label: t('objectLock.unitDays') },
                { value: 'Years', label: t('objectLock.unitYears') },
              ]}
              onValueChange={(next) => setUnit(next as typeof unit)}
            />
          )}
        </FormField>
      </div>
      <div className="flex gap-2">
        <Button size="sm" disabled={!valid} onClick={() => onSave({ mode, period: n, unit })}>
          {t('common.save')}
        </Button>
        <Button size="sm" variant="outline" onClick={() => setRemoving(true)}>
          {t('objectLock.removeDefault')}
        </Button>
      </div>
      <ConfirmDialog
        open={removing}
        onOpenChange={setRemoving}
        tone="danger"
        title={t('objectLock.removeConfirm')}
        confirmLabel={t('objectLock.removeConfirmLabel')}
        onConfirm={() => {
          setRemoving(false);
          onRemove();
        }}
      />
    </div>
  );
}
