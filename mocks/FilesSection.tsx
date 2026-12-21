import { useEffect, useMemo, useRef, useState } from 'react';
import type { TableSort } from '@noix-dev/brix-core';
import { FilesView } from '../src/renderer/views/files/FilesView';
import type { EntryVM } from '../src/renderer/views/types';
import { DetailMock } from './DetailMock';
import { entries } from './fixtures';
import type { SectionProps } from './placeholders';

const PAGE = 1000;
const PAGE_DELAY_MS = 300;

/** Folders first, then by the sort's column; the fixture order (by name) without a sort. */
function sortEntries(list: EntryVM[], sort: TableSort): EntryVM[] {
  if (sort === null) return list;
  const sign = sort.direction === 'asc' ? 1 : -1;
  const value = (entry: EntryVM): string | number =>
    sort.column === 'size' ? (entry.size ?? -1) : sort.column === 'lastModified' ? (entry.lastModified ?? '') : entry.name;
  return [...list].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
    const x = value(a);
    const y = value(b);
    return x < y ? -sign : x > y ? sign : 0;
  });
}

/** Fixture listing paged like a real prefix: 1,000 rows, then 1,000 more per end reached. */
function FilesMock({ mockState, bucket, prefix, selection, setPrefix, setSelection, setSection }: SectionProps) {
  const [sort, setSort] = useState<TableSort>(null);
  const [shown, setShown] = useState(PAGE);
  const [loadingMore, setLoadingMore] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  // Sorting by size or last modified sorts the whole prefix; phase 2's data hook loads it all first.
  const all = useMemo(() => sortEntries(entries(prefix), sort), [prefix, sort]);
  const visible = useMemo(() => all.slice(0, shown), [all, shown]);
  const hasMore = shown < all.length;

  const loadMore = () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setShown((n) => n + PAGE);
      setLoadingMore(false);
    }, PAGE_DELAY_MS);
  };

  // The detail shows when exactly one selected key is an object (a folder is no object).
  const selected = selection.length === 1 ? all.find((entry) => entry.key === selection[0]) : undefined;
  const detail =
    selected !== undefined && selected.kind === 'object' ? (
      <DetailMock key={selected.key} entry={selected} bucket={bucket} onClose={() => setSelection([])} />
    ) : undefined;

  return (
    <FilesView
      bucket={bucket?.name ?? null}
      prefix={prefix}
      entries={mockState === 'ready' ? visible : []}
      state={mockState}
      hasMore={mockState === 'ready' && hasMore}
      loadingMore={loadingMore}
      onEndReached={loadMore}
      sort={sort}
      onSortChange={setSort}
      selectedKeys={selection}
      onSelectedKeysChange={setSelection}
      onOpen={(entry) => console.info('[mock] open', entry)}
      onNavigate={setPrefix}
      onDropFiles={(files, target) =>
        console.info(
          '[mock] drop files',
          target,
          files.map((f) => f.path),
        )
      }
      onMove={(keys, target) => console.info('[mock] move', keys, '->', target)}
      onAction={(action, keys) => {
        if (action === 'bucketSettings') setSection('bucketSettings');
        console.info('[mock] action', action, keys);
      }}
      detail={detail}
    />
  );
}

/** Starts each bucket and prefix fresh: first page, no pending load. */
export function FilesSection(props: SectionProps) {
  return <FilesMock key={`${props.bucket?.name ?? ''}/${props.prefix}`} {...props} />;
}
