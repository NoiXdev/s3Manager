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
} from '@noix-dev/brix-react';

/** Expiry choices in seconds, as the old dialog offered them. */
export const UPLOAD_LINK_EXPIRIES = [
  { seconds: 3600, labelKey: 'files.uploadLink.expiry1h' },
  { seconds: 86400, labelKey: 'files.uploadLink.expiry24h' },
  { seconds: 604800, labelKey: 'files.uploadLink.expiry7d' },
] as const;

export interface UploadLinkDialogViewProps {
  open: boolean;
  /** The folder the link uploads into. */
  prefix: string;
  fileName: string;
  onFileNameChange(fileName: string): void;
  /** Seconds; one of `UPLOAD_LINK_EXPIRIES`. */
  expiry: number;
  onExpiryChange(seconds: number): void;
  generating: boolean;
  /** The presigned PUT URL, once generated. */
  url: string | null;
  error: string | null;
  onGenerate(): void;
  onCopy(): void;
  onClose(): void;
}

export function UploadLinkDialogView({
  open,
  prefix,
  fileName,
  onFileNameChange,
  expiry,
  onExpiryChange,
  generating,
  url,
  error,
  onGenerate,
  onCopy,
  onClose,
}: UploadLinkDialogViewProps) {
  const { t } = useTranslation();
  const trimmed = fileName.trim();
  const valid = trimmed !== '' && !trimmed.includes('/');

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={t('files.uploadLink.title')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.close')}
          </Button>
          <Button disabled={!valid} loading={generating} onClick={onGenerate}>
            {t('files.uploadLink.generateLink')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField label={t('files.uploadLink.fileName')}>
          {({ attrs }) => <Input {...attrs} autoFocus value={fileName} onValueChange={onFileNameChange} />}
        </FormField>
        <FormField label={t('files.uploadLink.expiry')}>
          {({ attrs }) => (
            <Select value={String(expiry)} onValueChange={(next) => onExpiryChange(Number(next))}>
              <SelectTrigger className="w-full" {...attrs}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {UPLOAD_LINK_EXPIRIES.map((option) => (
                  <SelectItem key={option.seconds} value={String(option.seconds)}>
                    {t(option.labelKey)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
        <p className="text-muted-foreground text-xs">
          {t('files.uploadLink.uploadsTo')} <code className="font-mono break-all">{`${prefix}${trimmed}`}</code>
        </p>
        {error !== null && <Callout tone="danger">{error}</Callout>}
        {url !== null && (
          <div className="border-border flex flex-col gap-2 border-t pt-3">
            <Input readOnly aria-label={t('files.uploadLink.uploadUrlAria')} className="font-mono text-xs" value={url} />
            <Button className="self-end" size="sm" variant="outline" onClick={onCopy}>
              {t('files.uploadLink.copy')}
            </Button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
