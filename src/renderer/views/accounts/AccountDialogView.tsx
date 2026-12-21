import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Callout,
  Dialog,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SwitchField,
} from '@noix-dev/brix-react';
import type { AccountVM } from '../types';
import { PROVIDER_OPTIONS } from './providerBadge';

export interface AccountFormValue {
  label: string;
  provider: AccountVM['provider'];
  region: string;
  /** Custom provider only. */
  endpoint?: string;
  accessKeyId: string;
  /** Empty while editing means "keep the stored secret". */
  secretAccessKey: string;
  /** Custom provider only. */
  pathStyle?: boolean;
}

export type TestState = 'idle' | 'testing' | 'ok' | { error: string };

export interface AccountDialogViewProps {
  open: boolean;
  initial: Partial<AccountVM> & { accessKeyId?: string; pathStyle?: boolean };
  editing: boolean;
  testState: TestState;
  onTest(value: AccountFormValue): void;
  onSave(value: AccountFormValue): void;
  onClose(): void;
}

/** The dialog owns its draft: it is mounted fresh each time `open` turns true, so it re-seeds from `initial`. */
export function AccountDialogView({ open, ...rest }: AccountDialogViewProps) {
  return open ? <AccountDialogBody {...rest} /> : null;
}

function AccountDialogBody({ initial, editing, testState, onTest, onSave, onClose }: Omit<AccountDialogViewProps, 'open'>) {
  const { t } = useTranslation();
  const formId = useId();
  const [label, setLabel] = useState(initial.label ?? '');
  const [provider, setProvider] = useState<AccountVM['provider']>(initial.provider ?? 'aws');
  const [region, setRegion] = useState(initial.region ?? '');
  const [endpoint, setEndpoint] = useState(initial.endpoint ?? '');
  const [pathStyle, setPathStyle] = useState(initial.pathStyle ?? true);
  const [accessKeyId, setAccessKeyId] = useState(initial.accessKeyId ?? '');
  const [secretAccessKey, setSecretAccessKey] = useState('');

  const custom = provider === 'custom';
  const value: AccountFormValue = {
    label,
    provider,
    region,
    accessKeyId,
    secretAccessKey,
    ...(custom ? { endpoint, pathStyle } : {}),
  };
  const canSave = label.trim() !== '' && accessKeyId.trim() !== '' && (editing || secretAccessKey.trim() !== '');
  const submit = () => {
    if (canSave) onSave(value);
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={editing ? t('accounts.editTitle') : t('accounts.quickAddTitle')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form={formId} disabled={!canSave}>
            {editing ? t('accounts.saveChanges') : t('accounts.add')}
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
        onKeyDown={(event) => {
          // Save lives in the dialog footer (linked via `form`); handle Enter here so implicit
          // submission does not depend on the browser resolving a default button outside the form.
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
          if (!(event.target instanceof HTMLInputElement)) return;
          event.preventDefault();
          submit();
        }}
      >
        <FormField label={t('accounts.label')}>
          {({ attrs }) => <Input {...attrs} value={label} onValueChange={setLabel} />}
        </FormField>
        <FormField label={t('accounts.provider')}>
          {({ attrs }) => (
            <Select
              value={provider}
              onValueChange={(next) => {
                const nextProvider = next as AccountVM['provider'];
                setProvider(nextProvider);
                if (nextProvider === 'custom' && region.trim() === '') setRegion('us-east-1');
              }}
            >
              <SelectTrigger {...attrs}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PROVIDER_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
        {custom && (
          <>
            <FormField label={t('accounts.endpointUrl')}>
              {({ attrs }) => (
                <Input
                  {...attrs}
                  placeholder={t('accounts.endpointPlaceholder')}
                  value={endpoint}
                  onValueChange={setEndpoint}
                />
              )}
            </FormField>
            <SwitchField label={t('accounts.pathStyle')} value={pathStyle} onValueChange={setPathStyle} />
          </>
        )}
        <FormField label={t('accounts.region')}>
          {({ attrs }) => <Input {...attrs} value={region} onValueChange={setRegion} />}
        </FormField>
        <FormField label={t('accounts.accessKeyId')}>
          {({ attrs }) => <Input {...attrs} value={accessKeyId} onValueChange={setAccessKeyId} />}
        </FormField>
        <FormField label={t('accounts.secretAccessKey')}>
          {({ attrs }) => (
            <Input
              {...attrs}
              type="password"
              autoComplete="off"
              placeholder={editing ? t('accounts.secretPlaceholder') : undefined}
              value={secretAccessKey}
              onValueChange={setSecretAccessKey}
            />
          )}
        </FormField>
        <div className="flex flex-col items-start gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={testState === 'testing'}
            onClick={() => onTest(value)}
          >
            {testState === 'testing' ? t('accounts.testing') : t('accounts.testConnection')}
          </Button>
          {testState === 'ok' && <Callout tone="success">{t('accounts.connectionOk')}</Callout>}
          {typeof testState === 'object' && <Callout tone="danger">{testState.error}</Callout>}
        </div>
      </form>
    </Dialog>
  );
}
