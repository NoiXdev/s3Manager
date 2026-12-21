import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { DataTableColumn } from '@noix-dev/brix-core';
import { Badge, ConfirmDialog, DataTable, EmptyState, type RowMenuAction } from '@noix-dev/brix-react';
import { formatBytes, formatTimestamp } from '../../../lib/format';
import type { VersionVM } from '../../types';

interface Props {
  name: string;
  versions: VersionVM[];
  onRestore(id: string): void;
  onDownload(id: string): void;
  onDelete(id: string): void;
}

export function VersionsTab({ name, versions, onRestore, onDownload, onDelete }: Props) {
  const { t } = useTranslation();
  const [deleting, setDeleting] = useState<VersionVM | null>(null);

  const columns = useMemo<DataTableColumn[]>(
    () => [
      { key: 'id', label: t('files.detail.columnVersion'), alwaysVisible: true, truncate: true },
      { key: 'lastModified', label: t('files.metadata.lastModified'), width: '9rem' },
      { key: 'size', label: t('files.metadata.size'), align: 'right', alwaysVisible: true, minWidth: '5rem' },
    ],
    [t],
  );

  const cells: Record<string, (state: { row: VersionVM }) => ReactNode> = {
    id: ({ row }) => (
      <span className="inline-flex max-w-full items-center gap-2">
        <span className="min-w-0 truncate font-mono text-xs" title={row.id}>
          {row.id}
        </span>
        {row.latest && <Badge tone="success">{t('versioning.latest')}</Badge>}
        {row.deleteMarker && <Badge tone="danger">{t('versioning.deleteMarker')}</Badge>}
      </span>
    ),
    lastModified: ({ row }) => formatTimestamp(row.lastModified),
    size: ({ row }) => (row.deleteMarker ? '—' : formatBytes(row.size)),
  };

  const rowActions = (row: VersionVM): RowMenuAction[] => {
    if (row.deleteMarker) {
      return [{ label: t('versioning.removeMarker'), handler: () => setDeleting(row), danger: true, testid: 'version-delete' }];
    }
    return [
      { label: t('versioning.download'), handler: () => onDownload(row.id), testid: 'version-download' },
      ...(row.latest ? [] : [{ label: t('versioning.restore'), handler: () => onRestore(row.id), testid: 'version-restore' }]),
      { label: t('versioning.deleteVersion'), handler: () => setDeleting(row), danger: true, testid: 'version-delete' },
    ];
  };

  const marker = deleting?.deleteMarker === true;

  return (
    <div className="pt-3">
      <DataTable<VersionVM>
        columnMenu={false}
        aria-label={t('versioning.versionsTitle', { name })}
        columns={columns}
        rows={versions}
        rowKey={(row) => row.id}
        rowLabel={(row) => row.id}
        cells={cells}
        sort={null}
        rowActions={rowActions}
        empty={<EmptyState title={t('versioning.noVersions')} />}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        tone="danger"
        title={marker ? t('versioning.removeMarkerConfirm') : t('versioning.deleteConfirm')}
        confirmLabel={marker ? t('versioning.removeMarkerConfirmLabel') : t('versioning.deleteConfirmLabel')}
        onConfirm={() => {
          if (deleting) onDelete(deleting.id);
          setDeleting(null);
        }}
      />
    </div>
  );
}
