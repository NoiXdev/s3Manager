import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Callout, Dialog, FormField, Input, SwitchField } from '@noix-dev/brix-react';
import { submitOnEnter } from '../shared/submitOnEnter';

/** S3 bucket naming rules, as the old create dialog checked them. */
export function isValidBucketName(name: string): boolean {
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(name)) return false;
  if (name.includes('..')) return false; // no consecutive dots
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(name)) return false; // not IP-address formatted
  return true;
}

export interface CreateBucketValue {
  name: string;
  /** Only when the dialog was given a `regionDefault`. */
  region?: string;
  versioning: boolean;
  objectLock: boolean;
}

export interface CreateBucketDialogViewProps {
  open: boolean;
  /** Seeds a region field; without it the bucket goes to the account's region and no field shows. */
  regionDefault?: string;
  creating: boolean;
  error: string | null;
  onCreate(value: CreateBucketValue): void;
  onClose(): void;
}

/** Mounted fresh each time `open` turns true, so the draft starts empty. */
export function CreateBucketDialogView({ open, ...rest }: CreateBucketDialogViewProps) {
  return open ? <CreateBucketBody {...rest} /> : null;
}

function CreateBucketBody({ regionDefault, creating, error, onCreate, onClose }: Omit<CreateBucketDialogViewProps, 'open'>) {
  const { t } = useTranslation();
  const formId = useId();
  const [name, setName] = useState('');
  const [region, setRegion] = useState(regionDefault ?? '');
  const [objectLock, setObjectLock] = useState(false);
  const [versioning, setVersioning] = useState(false);

  const trimmed = name.trim();
  const valid = isValidBucketName(trimmed);
  const canCreate = valid && !creating;
  const submit = () => {
    if (!canCreate) return;
    onCreate({
      name: trimmed,
      ...(regionDefault !== undefined ? { region: region.trim() } : {}),
      // Object Lock requires versioning, as the old dialog enforced.
      versioning: objectLock || versioning,
      objectLock,
    });
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={t('buckets.createTitle')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form={formId} disabled={!valid} loading={creating}>
            {t('buckets.create')}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        onKeyDown={submitOnEnter(submit)}
      >
        <FormField label={t('buckets.name')} error={trimmed !== '' && !valid ? t('buckets.nameRules') : undefined}>
          {({ attrs }) => <Input {...attrs} autoFocus value={name} onValueChange={setName} />}
        </FormField>
        {regionDefault !== undefined && (
          <FormField label={t('accounts.region')}>
            {({ attrs }) => <Input {...attrs} value={region} onValueChange={setRegion} />}
          </FormField>
        )}
        <SwitchField label={t('buckets.enableObjectLock')} value={objectLock} onValueChange={setObjectLock} />
        <SwitchField
          label={t('buckets.enableVersioning')}
          value={objectLock || versioning}
          onValueChange={setVersioning}
          disabled={objectLock}
        />
        <p className="text-muted-foreground text-xs">{t('buckets.createHelp')}</p>
        {error !== null && <Callout tone="danger">{error}</Callout>}
      </form>
    </Dialog>
  );
}
