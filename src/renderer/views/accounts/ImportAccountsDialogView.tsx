import { useTranslation } from 'react-i18next';
import { Badge, Button, Callout, Dialog, FormField, Input, SegmentedChoice, Textarea } from '@noix-dev/brix-react';
import type { AccountVM } from '../types';
import { ProviderBadge } from './providerBadge';

export type DuplicateMode = 'skip' | 'copy' | 'replace';

export interface ImportPreviewRow {
  label: string;
  provider: AccountVM['provider'];
  /** An account with this name is already stored. */
  exists: boolean;
}

export interface ImportAccountsDialogViewProps {
  open: boolean;
  blob: string;
  onBlobChange(blob: string): void;
  onLoadFile(): void;
  encrypted: boolean;
  password: string;
  onPasswordChange(password: string): void;
  checking: boolean;
  previewError: string | null;
  preview: ImportPreviewRow[] | null;
  duplicateMode: DuplicateMode;
  onDuplicateModeChange(mode: DuplicateMode): void;
  importing: boolean;
  onImport(): void;
  onClose(): void;
}

export function ImportAccountsDialogView({
  open,
  blob,
  onBlobChange,
  onLoadFile,
  encrypted,
  password,
  onPasswordChange,
  checking,
  previewError,
  preview,
  duplicateMode,
  onDuplicateModeChange,
  importing,
  onImport,
  onClose,
}: ImportAccountsDialogViewProps) {
  const { t } = useTranslation();
  const existing = preview?.filter((row) => row.exists).length ?? 0;
  const canImport = preview !== null && preview.length > 0 && !checking && !importing;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={t('transfer.importTitle')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button disabled={!canImport} onClick={onImport}>
            {t('transfer.import')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Textarea
          aria-label={t('transfer.pasteAria')}
          placeholder={t('transfer.pastePlaceholder')}
          value={blob}
          onValueChange={onBlobChange}
          rows={4}
          className="font-mono text-xs break-all"
        />
        <div>
          <Button size="sm" variant="outline" onClick={onLoadFile}>
            {t('transfer.loadFile')}
          </Button>
        </div>
        {encrypted && (
          <FormField label={t('transfer.importPassword')}>
            {({ attrs }) => (
              <Input {...attrs} type="password" autoComplete="off" value={password} onValueChange={onPasswordChange} />
            )}
          </FormField>
        )}
        <div className="flex flex-col gap-2 text-sm" aria-live="polite">
          {checking && <span className="text-muted-foreground">{t('transfer.checking')}</span>}
          {!checking && previewError !== null && <Callout tone="danger">{previewError}</Callout>}
          {!checking && previewError === null && encrypted && preview === null && (
            <span className="text-muted-foreground">{t('transfer.encryptedHint')}</span>
          )}
          {!checking && preview !== null && (
            <>
              <p>{t('transfer.previewCount', { count: preview.length })}</p>
              <ul className="flex max-h-40 flex-col gap-1 overflow-auto">
                {preview.map((row, index) => (
                  <li key={index} className="flex items-center gap-2">
                    <span className="min-w-0 truncate">{row.label}</span>
                    <ProviderBadge provider={row.provider} />
                    {row.exists && <Badge tone="warning">{t('transfer.nameExists')}</Badge>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        {existing > 0 && (
          <div className="flex flex-col gap-2">
            <Callout tone="warning">{t('transfer.duplicateWarning', { count: existing })}</Callout>
            <p className="text-sm font-medium">{t('transfer.duplicateMode')}</p>
            <SegmentedChoice
              groupLabel={t('transfer.duplicateMode')}
              value={duplicateMode}
              options={[
                { value: 'skip', label: t('transfer.duplicateSkip') },
                { value: 'copy', label: t('transfer.duplicateCopy') },
                { value: 'replace', label: t('transfer.duplicateReplace') },
              ]}
              onValueChange={(next) => onDuplicateModeChange(next as DuplicateMode)}
            />
          </div>
        )}
      </div>
    </Dialog>
  );
}
