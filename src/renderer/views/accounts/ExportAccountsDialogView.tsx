import { useTranslation } from 'react-i18next';
import { Button, Callout, Dialog, FormField, Input, Textarea } from '@noix-dev/brix-react';

export interface ExportAccountsDialogViewProps {
  open: boolean;
  /** How many accounts the export covers; none disables Generate. */
  count: number;
  password: string;
  onPasswordChange(password: string): void;
  generating: boolean;
  /** The exported string, once generated. */
  result: string | null;
  onGenerate(): void;
  onCopy(): void;
  onDownload(): void;
  onClose(): void;
}

export function ExportAccountsDialogView({
  open,
  count,
  password,
  onPasswordChange,
  generating,
  result,
  onGenerate,
  onCopy,
  onDownload,
  onClose,
}: ExportAccountsDialogViewProps) {
  const { t } = useTranslation();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={t('transfer.exportTitle')}
      footer={
        result === null ? (
          <Button disabled={generating || count === 0} onClick={onGenerate}>
            {t('transfer.generate')}
          </Button>
        ) : (
          <>
            <Button variant="outline" onClick={onCopy}>
              {t('transfer.copy')}
            </Button>
            <Button variant="outline" onClick={onDownload}>
              {t('transfer.download')}
            </Button>
          </>
        )
      }
    >
      {result === null ? (
        <div className="flex flex-col gap-3">
          <FormField label={t('transfer.password')}>
            {({ attrs }) => (
              <Input {...attrs} type="password" autoComplete="new-password" value={password} onValueChange={onPasswordChange} />
            )}
          </FormField>
          {password.length === 0 && <Callout tone="warning">{t('transfer.noPasswordWarning')}</Callout>}
        </div>
      ) : (
        <Textarea
          aria-label={t('transfer.resultAria')}
          readOnly
          value={result}
          rows={5}
          className="font-mono text-xs break-all"
        />
      )}
    </Dialog>
  );
}
