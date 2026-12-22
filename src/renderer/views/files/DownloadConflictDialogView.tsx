import { useTranslation } from 'react-i18next';
import { Button, Dialog, SegmentedChoice } from '@noix-dev/brix-react';

/** What a download into a folder does with a file that already exists there (the `downloadMany` `conflict`). */
export type DownloadConflictPolicy = 'skip' | 'overwrite' | 'keepBoth';

export interface DownloadConflictDialogViewProps {
  open: boolean;
  value: DownloadConflictPolicy;
  onValueChange(value: DownloadConflictPolicy): void;
  /** Go on to choosing the folder. */
  onContinue(): void;
  onClose(): void;
}

/** Asked before a download into a folder, so existing files are never replaced unasked. */
export function DownloadConflictDialogView({ open, value, onValueChange, onContinue, onClose }: DownloadConflictDialogViewProps) {
  const { t } = useTranslation();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={t('files.downloadConflict.title')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={onContinue}>{t('files.downloadConflict.continue')}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm font-medium">{t('files.downloadConflict.label')}</p>
        <SegmentedChoice<DownloadConflictPolicy>
          groupLabel={t('files.downloadConflict.label')}
          value={value}
          onValueChange={onValueChange}
          options={[
            { value: 'skip', label: t('files.downloadConflict.skip') },
            { value: 'overwrite', label: t('files.downloadConflict.overwrite') },
            { value: 'keepBoth', label: t('files.downloadConflict.keepBoth') },
          ]}
        />
        <p className="text-muted-foreground text-xs">{t('files.downloadConflict.help')}</p>
      </div>
    </Dialog>
  );
}
