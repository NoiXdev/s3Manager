import { useMemo, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { dragHasFiles, readDragItems, readDroppedFiles, type DraggedItem, type TableSort } from '@noix-dev/brix-core';
import {
  Breadcrumbs,
  Button,
  DataTable,
  DropArea,
  EmptyState,
  PageHeader,
  SplitButton,
  type BreadcrumbItem,
  type RowMenuAction,
} from '@noix-dev/brix-react';
import type { DroppedFile, EntryVM } from '../types';
import { fileCells, fileColumns } from './fileCells';

export type FilesAction =
  | 'upload'
  | 'uploadFolder'
  | 'newFolder'
  | 'uploadLink'
  | 'refresh'
  | 'bucketSettings'
  | 'download'
  | 'delete'
  | 'rename'
  | 'move';

export interface FilesViewProps {
  bucket: string | null;
  prefix: string;
  entries: EntryVM[];
  state: 'ready' | 'loading' | 'empty' | 'error';
  hasMore: boolean;
  loadingMore: boolean;
  onEndReached(): void;
  sort: TableSort;
  onSortChange(sort: TableSort): void;
  selectedKeys: string[];
  onSelectedKeysChange(keys: string[]): void;
  onOpen(entry: EntryVM): void;
  onNavigate(prefix: string): void;
  onDropFiles(files: DroppedFile[], targetPrefix: string): void;
  onMove(keys: string[], targetPrefix: string): void;
  onAction(action: FilesAction, keys: string[]): void;
  detail?: ReactNode;
}

/** The kind and source a drag of entries carries, so drags from other lists are not taken for moves. */
const ENTRY_KIND = 'files-entry';
const DRAG_SOURCE = 'files-view';

interface Crumb {
  label: string;
  prefix: string;
}

/** The bucket, then one crumb per prefix level; each crumb's prefix is the key up to its slash. */
function crumbsOf(bucket: string, prefix: string): Crumb[] {
  const crumbs: Crumb[] = [{ label: bucket, prefix: '' }];
  if (prefix === '') return crumbs;
  const segments = prefix.endsWith('/') ? prefix.slice(0, -1).split('/') : prefix.split('/');
  segments.forEach((segment, i) => {
    crumbs.push({ label: segment, prefix: segments.slice(0, i + 1).join('/') + '/' });
  });
  return crumbs;
}

/** The entry keys a brix drag from this view carries, or `null` for any other drag. */
function draggedEntryKeys(event: DragEvent): string[] | null {
  const items = readDragItems(event)?.items;
  if (!items || !items.every((item) => item.kind === ENTRY_KIND)) return null;
  return items.map((item) => item.id);
}

export function FilesView({
  bucket,
  prefix,
  entries,
  state,
  hasMore,
  loadingMore,
  onEndReached,
  sort,
  onSortChange,
  selectedKeys,
  onSelectedKeysChange,
  onOpen,
  onNavigate,
  onDropFiles,
  onMove,
  onAction,
  detail,
}: FilesViewProps) {
  const { t } = useTranslation();
  const columns = useMemo(() => fileColumns(t), [t]);
  const nameByKey = useMemo(() => new Map(entries.map((entry) => [entry.key, entry.name])), [entries]);

  if (bucket === null) {
    return <EmptyState size="page" className="h-full" title={t('files.selectBucket')} />;
  }

  const crumbs = crumbsOf(bucket, prefix);
  const crumbItems: BreadcrumbItem[] = crumbs.map((crumb, i) => ({ label: crumb.label, to: `#crumb-${i}` }));
  const location = `${bucket}/${prefix}`;
  const title = crumbs[crumbs.length - 1].label;

  /** Desktop files dropped on a target: read them now (the transfer empties after the handler), hand them on. */
  const dropFilesFrom = (event: DragEvent, targetPrefix: string) => {
    readDroppedFiles(event, { folders: true })
      .then((dropped) => {
        if (dropped.files.length > 0) onDropFiles(dropped.files, targetPrefix);
      })
      // The view has no error channel; phase 2 decides how a failed read is shown.
      .catch((error: unknown) => console.error('Reading dropped files failed', error));
  };

  const openEntry = (entry: EntryVM) => (entry.kind === 'folder' ? onNavigate(entry.key) : onOpen(entry));

  const rowActions = (entry: EntryVM): RowMenuAction[] => [
    { label: t('files.open'), handler: () => openEntry(entry), testid: 'files-row-open' },
    { label: t('files.download'), handler: () => onAction('download', [entry.key]), testid: 'files-row-download' },
    { label: t('files.rename'), handler: () => onAction('rename', [entry.key]), testid: 'files-row-rename' },
    { label: t('files.move'), handler: () => onAction('move', [entry.key]), testid: 'files-row-move' },
    { label: t('files.delete'), handler: () => onAction('delete', [entry.key]), danger: true, testid: 'files-row-delete' },
  ];

  const dragItems = (keys: (string | number)[]): DraggedItem[] =>
    keys.map((key) => ({ id: String(key), kind: ENTRY_KIND, label: nameByKey.get(String(key)) ?? String(key) }));

  const folderTakes = (entry: EntryVM, event: DragEvent): boolean => {
    if (entry.kind !== 'folder') return false;
    if (dragHasFiles(event)) return true;
    const keys = draggedEntryKeys(event);
    return keys !== null && !keys.includes(entry.key);
  };

  const onRowDrop = ({ key, event }: { key: string | number; event: DragEvent }) => {
    const keys = draggedEntryKeys(event);
    if (keys !== null) onMove(keys, String(key));
    else dropFilesFrom(event, String(key));
  };

  /** Entries all live in `prefix`, so moving them to the current crumb would change nothing. */
  const crumbTakes = (index: number, event: DragEvent): boolean => {
    if (dragHasFiles(event)) return true;
    return draggedEntryKeys(event) !== null && crumbs[index].prefix !== prefix;
  };

  const onCrumbDrop = ({ index, event }: { index: number; event: DragEvent }) => {
    const target = crumbs[index].prefix;
    const keys = draggedEntryKeys(event);
    if (keys === null) dropFilesFrom(event, target);
    else if (target !== prefix) onMove(keys, target);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'F5') return;
    event.preventDefault();
    onAction('refresh', []);
  };

  const emptyState =
    state === 'error' ? (
      <EmptyState variant="error" onRetry={() => onAction('refresh', [])} />
    ) : (
      <EmptyState
        title={t('files.folderEmpty')}
        description={t('files.folderEmptyHint')}
        actions={
          <Button size="sm" variant="outline" data-testid="files-empty-upload" onClick={() => onAction('upload', [])}>
            {t('files.upload')}
          </Button>
        }
      />
    );

  const rows = state === 'ready' ? entries : [];

  const list = (
    <DropArea
      className="flex min-h-0 flex-1 flex-col"
      folders
      target={location}
      disabled={state === 'loading' || state === 'error'}
      onFiles={(dropped) => {
        if (dropped.files.length > 0) onDropFiles(dropped.files, prefix);
      }}
    >
      <DataTable<EntryVM>
        className="min-h-0 flex-1"
        aria-label={t('files.tableLabel', { location })}
        columns={columns}
        rows={rows}
        rowKey={(entry) => entry.key}
        rowLabel={(entry) => entry.name}
        cells={fileCells}
        sort={sort}
        onSortChange={onSortChange}
        loading={state === 'loading'}
        empty={emptyState}
        selectedKeys={selectedKeys}
        onSelectedKeysChange={(keys) => onSelectedKeysChange(keys.map(String))}
        selectionCount
        rowActivatable
        onRowActivate={openEntry}
        rowActions={rowActions}
        rowDraggable
        dragId={DRAG_SOURCE}
        dragItems={dragItems}
        canDrop={folderTakes}
        onRowDrop={onRowDrop}
        virtual
        virtualHeight="100%"
        flush
        backToTop
        loadingMore={loadingMore}
        onEndReached={hasMore ? onEndReached : undefined}
        toolbar={({ columnMenu }) => (
          <div className="flex flex-1 items-center gap-2 px-4">
            {selectedKeys.length > 0 && (
              <div role="group" aria-label={t('files.selectionActions')} className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => onAction('download', selectedKeys)}>
                  {t('files.download')}
                </Button>
                <Button size="sm" variant="outline" onClick={() => onAction('move', selectedKeys)}>
                  {t('files.move')}
                </Button>
                <Button size="sm" variant="destructive" onClick={() => onAction('delete', selectedKeys)}>
                  {t('files.delete')}
                </Button>
              </div>
            )}
            <div className="ms-auto">{columnMenu}</div>
          </div>
        )}
      />
    </DropArea>
  );

  return (
    <div className="flex h-full min-h-0 flex-col" onKeyDown={onKeyDown}>
      <PageHeader
        title={title}
        back={
          <Breadcrumbs
            className="mb-1.5"
            items={crumbItems}
            onNavigate={(to, event) => {
              event.preventDefault();
              const index = crumbItems.findIndex((item) => item.to === to);
              if (index !== -1) onNavigate(crumbs[index].prefix);
            }}
            canDrop={(_item, index, event) => crumbTakes(index, event)}
            onCrumbDrop={onCrumbDrop}
          />
        }
        actions={
          <>
            <SplitButton
              testid="files-upload"
              primary={{ value: 'upload', label: t('files.upload') }}
              items={[{ value: 'uploadFolder', label: t('files.uploadFolder') }]}
              onSelect={(value) => onAction(value as 'upload' | 'uploadFolder', [])}
            />
            <Button size="sm" variant="outline" onClick={() => onAction('newFolder', [])}>
              {t('files.newFolder')}
            </Button>
            <Button size="sm" variant="outline" onClick={() => onAction('uploadLink', [])}>
              {t('files.uploadLinkButton')}
            </Button>
            <Button size="sm" variant="outline" onClick={() => onAction('refresh', [])}>
              {t('files.refresh')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onAction('bucketSettings', [])}>
              {t('files.bucketSettings')}
            </Button>
          </>
        }
      />
      {detail === undefined ? (
        list
      ) : (
        // A plain two-column grid, not Brix FrameListDetail: that frame caps the list at 480px,
        // the wrong shape for a wide file table (ruling R6; inspector frame: NoiXdev/noix-brix#159).
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_24rem] grid-rows-[minmax(0,1fr)]">
          <div className="flex min-h-0 min-w-0 flex-col">{list}</div>
          <aside aria-label={t('files.detailLabel')} className="border-border min-h-0 overflow-y-auto border-s">
            {detail}
          </aside>
        </div>
      )}
    </div>
  );
}
