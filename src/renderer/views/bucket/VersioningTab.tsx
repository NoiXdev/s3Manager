import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, Button, ConfirmDialog } from '@noix-dev/brix-react';
import type { BucketVM } from '../types';

interface Props {
  status: BucketVM['versioning'];
  onChange(next: 'enabled' | 'suspended'): void;
  /** A change is in flight: Enable and Suspend are off until it settled. */
  busy?: boolean;
}

const STATUS_KEY = {
  unversioned: 'versioning.statusUnversioned',
  enabled: 'versioning.statusEnabled',
  suspended: 'versioning.statusSuspended',
} as const;

export function VersioningTab({ status, onChange, busy = false }: Props) {
  const { t } = useTranslation();
  const [suspending, setSuspending] = useState(false);

  return (
    <div className="flex max-w-lg flex-col gap-3 pt-3">
      <div className="flex items-center gap-2">
        <span className="text-muted-foreground text-sm">{t('versioning.statusLabel')}</span>
        <Badge tone={status === 'enabled' ? 'success' : status === 'suspended' ? 'warning' : 'neutral'}>{t(STATUS_KEY[status])}</Badge>
      </div>
      <p className="text-muted-foreground text-sm">{t('versioning.note')}</p>
      {status === 'enabled' ? (
        <Button size="sm" variant="outline" className="self-start" disabled={busy} onClick={() => setSuspending(true)}>
          {t('versioning.suspend')}
        </Button>
      ) : (
        <Button size="sm" className="self-start" disabled={busy} onClick={() => onChange('enabled')}>
          {t('versioning.enable')}
        </Button>
      )}
      <ConfirmDialog
        open={suspending}
        onOpenChange={setSuspending}
        tone="danger"
        title={t('versioning.suspendConfirm')}
        confirmLabel={t('versioning.suspendConfirmLabel')}
        onConfirm={() => {
          setSuspending(false);
          if (!busy) onChange('suspended');
        }}
      />
    </div>
  );
}
