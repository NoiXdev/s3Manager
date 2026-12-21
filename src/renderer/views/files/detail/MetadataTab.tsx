import { useTranslation } from 'react-i18next';
import { Button, FormField, Input, KeyValueRows } from '@noix-dev/brix-react';
import type { MetadataVM } from '../../types';
import { useDraft } from './useDraft';

interface Props {
  metadata: MetadataVM;
  onSave(metadata: MetadataVM): void;
}

/** The trimmed, non-blank keys that already appeared earlier in the list. */
function duplicateIndexes(rows: { key: string }[]): Set<number> {
  const seen = new Set<string>();
  const duplicates = new Set<number>();
  rows.forEach((row, index) => {
    const key = row.key.trim();
    if (key === '') return;
    if (seen.has(key)) duplicates.add(index);
    seen.add(key);
  });
  return duplicates;
}

export function MetadataTab({ metadata, onSave }: Props) {
  const { t } = useTranslation();
  const { draft, setDraft, dirty } = useDraft(metadata);
  const hasDuplicate = duplicateIndexes(draft.custom).size > 0;

  const save = () => {
    if (hasDuplicate) return;
    onSave({
      ...draft,
      custom: draft.custom.filter((row) => row.key.trim() !== '').map((row) => ({ key: row.key.trim(), value: row.value })),
    });
  };

  const field = (key: 'contentType' | 'cacheControl' | 'contentDisposition', label: string) => (
    <FormField label={label}>
      {({ attrs }) => <Input {...attrs} value={draft[key]} onValueChange={(next) => setDraft((prev) => ({ ...prev, [key]: next }))} />}
    </FormField>
  );

  return (
    <div className="flex flex-col gap-3 pt-3">
      {field('contentType', t('files.metadataDialog.contentTypeLabel'))}
      {field('cacheControl', t('files.metadataDialog.cacheControlLabel'))}
      {field('contentDisposition', t('files.metadataDialog.contentDispositionLabel'))}
      <KeyValueRows
        label={t('files.metadataDialog.customMetadata')}
        value={draft.custom}
        onValueChange={(custom) => setDraft((prev) => ({ ...prev, custom }))}
        validate={(rows) => {
          const duplicates = duplicateIndexes(rows);
          return rows.map((row, index) =>
            duplicates.has(index)
              ? { fields: { key: t('files.metadataDialog.duplicateKey', { key: row.key.trim() }) } }
              : undefined,
          );
        }}
      />
      <p className="text-muted-foreground text-xs">{t('files.metadataDialog.rewriteNote')}</p>
      <Button className="self-end" disabled={!dirty || hasDuplicate} onClick={save}>
        {t('files.metadataDialog.save')}
      </Button>
    </div>
  );
}
