import type { ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { FiFile, FiFolder } from 'react-icons/fi';
import type { DataTableColumn } from '@noix-dev/brix-core';
import { formatBytes, formatTimestamp } from '../../lib/format';
import type { EntryVM } from '../types';

/** The file list's columns; storage class is hidden until picked in the column menu. */
export function fileColumns(t: TFunction): DataTableColumn[] {
  return [
    { key: 'name', label: t('files.columnName'), sortable: true, alwaysVisible: true, truncate: true },
    { key: 'size', label: t('files.columnSize'), sortable: true, align: 'right', width: '7rem' },
    { key: 'lastModified', label: t('files.columnLastModified'), sortable: true, width: '13rem' },
    { key: 'storageClass', label: t('files.metadata.storageClass'), defaultVisible: false, width: '9rem' },
  ];
}

function NameCell({ entry }: { entry: EntryVM }) {
  const Glyph = entry.kind === 'folder' ? FiFolder : FiFile;
  return (
    <>
      <Glyph aria-hidden className="text-muted-foreground me-2 inline size-4 align-[-3px]" />
      {entry.name}
    </>
  );
}

/**
 * One render function per column key; names are drawn exactly as the key gives them. The name
 * column is `truncate`, so the table cuts it and names the whole text in a tooltip.
 */
export const fileCells: Record<string, (state: { row: EntryVM }) => ReactNode> = {
  name: ({ row }) => <NameCell entry={row} />,
  size: ({ row }) => (row.size === null ? '—' : formatBytes(row.size)),
  lastModified: ({ row }) => formatTimestamp(row.lastModified),
  storageClass: ({ row }) => row.storageClass ?? '—',
};
