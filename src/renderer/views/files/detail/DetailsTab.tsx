import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog, DescriptionList, SwitchField, type DescriptionItem } from '@noix-dev/brix-react';
import { formatBytes, formatTimestamp } from '../../../lib/format';
import type { ObjectVM } from '../../types';

export function DetailsTab({ object, onTogglePublic }: { object: ObjectVM; onTogglePublic(): void }) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);

  const visibility =
    object.public === null ? t('files.metadata.unavailable') : object.public ? t('files.detail.public') : t('files.detail.private');
  const items: DescriptionItem[] = [
    { label: t('files.metadata.key'), value: object.key, copy: true, wrap: true },
    { label: t('files.metadata.size'), value: object.size === null ? null : formatBytes(object.size) },
    { label: t('files.metadata.contentType'), value: object.contentType },
    { label: t('files.metadata.lastModified'), value: formatTimestamp(object.lastModified) },
    { label: t('files.metadata.storageClass'), value: object.storageClass ?? null },
    { label: t('files.metadata.etag'), value: object.etag, copy: true, wrap: true },
    { label: t('files.metadata.visibility'), value: visibility },
  ];

  return (
    <div className="flex flex-col gap-4 pt-3">
      <DescriptionList items={items} layout="columns" />
      <SwitchField
        label={t('files.detail.publicAccess')}
        value={object.public === true}
        disabledReason={object.public === null ? t('files.metadata.unavailable') : undefined}
        onValueChange={(next) => (next ? setAsking(true) : onTogglePublic())}
      />
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t('files.metadata.makePublicConfirm')}
        confirmLabel={t('files.metadata.makePublic')}
        onConfirm={() => {
          setAsking(false);
          onTogglePublic();
        }}
      />
    </div>
  );
}
