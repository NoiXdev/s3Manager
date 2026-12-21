import { useEffect, useMemo, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { TableSort } from '@noix-dev/brix-core';
import { objectsKey, useObjects } from '../../hooks/useObjects';
import { errorCode, humanErrorMessage } from '../../lib/result';
import { notify } from '../../lib/notify';
import type { EntryVM } from '../../views/types';

export interface Listing {
  /** Folders first, then objects. */
  entries: EntryVM[];
  state: 'ready' | 'loading' | 'empty' | 'error';
  hasMore: boolean;
  /** True while a page or a sort's full load runs. */
  loadingMore: boolean;
  loadMore(): void;
  refresh(): void;
}

/** Server order: name ascending, page by page. Anything else needs every row first. */
function needsEveryRow(sort: TableSort): boolean {
  return sort !== null && !(sort.column === 'name' && sort.direction === 'asc');
}

function compareBy(sort: NonNullable<TableSort>): (a: EntryVM, b: EntryVM) => number {
  const sign = sort.direction === 'asc' ? 1 : -1;
  const byName = (a: EntryVM, b: EntryVM) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  switch (sort.column) {
    case 'size':
      return (a, b) => sign * ((a.size ?? 0) - (b.size ?? 0)) || byName(a, b);
    case 'lastModified':
      // Entries without a date stay last in both directions.
      return (a, b) => {
        if (a.lastModified === null || b.lastModified === null) {
          return (a.lastModified === null ? 1 : 0) - (b.lastModified === null ? 1 : 0) || byName(a, b);
        }
        return sign * a.lastModified.localeCompare(b.lastModified) || byName(a, b);
      };
    default:
      return (a, b) => sign * byName(a, b);
  }
}

export function useListing(
  accountId: string | null,
  bucket: string | null,
  prefix: string,
  sort: TableSort,
): Listing {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { query, folders, files } = useObjects(accountId, bucket, prefix);
  const everyRow = needsEveryRow(sort);

  const pageFailed = query.isFetchNextPageError;
  const hasMore = query.hasNextPage && !pageFailed;
  const busy = query.isFetching;

  // A sort by size or date covers the whole prefix: pull the remaining pages, one after another.
  // `loadedPages` keeps the effect running after each page even when no render saw `busy` flip.
  const { fetchNextPage } = query;
  const loadedPages = query.data?.pages.length ?? 0;
  useEffect(() => {
    if (everyRow && hasMore && !busy) void fetchNextPage();
  }, [everyRow, hasMore, busy, loadedPages, fetchNextPage]);

  // One toast per failed page request, not per render.
  const toasted = useRef(0);
  useEffect(() => {
    if (!pageFailed || toasted.current === query.errorUpdatedAt) return;
    toasted.current = query.errorUpdatedAt;
    notify.fromError(t('files.loadMoreFailed'), {
      code: errorCode(query.error) ?? undefined,
      message: humanErrorMessage(query.error),
    });
  }, [pageFailed, query.errorUpdatedAt, query.error, t]);

  const entries = useMemo<EntryVM[]>(() => {
    const folderRows: EntryVM[] = folders.map((f) => ({
      key: f.prefix,
      name: f.name,
      kind: 'folder',
      size: null,
      lastModified: null,
    }));
    const objectRows: EntryVM[] = files.map((f) => ({
      key: f.key,
      name: f.name,
      kind: 'object',
      size: f.size,
      lastModified: f.lastModified,
      storageClass: f.storageClass ?? undefined,
    }));
    if (sort === null || !everyRow) return [...folderRows, ...objectRows];
    if (sort.column === 'name') return [...folderRows.reverse(), ...objectRows.reverse()];
    const compare = compareBy(sort);
    return [...folderRows, ...objectRows.sort(compare)];
  }, [folders, files, sort, everyRow]);

  let state: Listing['state'];
  if (bucket === null || accountId === null) state = 'ready';
  else if (query.isError && query.data === undefined) state = 'error';
  else if (query.isPending) state = 'loading';
  else if (entries.length === 0 && !query.hasNextPage) state = 'empty';
  else state = 'ready';

  return {
    entries,
    state,
    hasMore,
    loadingMore: query.isFetchingNextPage || (everyRow && hasMore),
    loadMore() {
      if (hasMore && !busy) void fetchNextPage();
    },
    refresh() {
      void queryClient.resetQueries({ queryKey: objectsKey(accountId, bucket, prefix) });
    },
  };
}
