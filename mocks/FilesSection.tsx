import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TableSort } from '@noix-dev/brix-core';
import { FilesView, type FilesAction } from '../src/renderer/views/files/FilesView';
import { NameDialogView } from '../src/renderer/views/files/NameDialogView';
import { MoveDialogView, type FolderChild } from '../src/renderer/views/files/MoveDialogView';
import { UploadLinkDialogView } from '../src/renderer/views/files/UploadLinkDialogView';
import {
  DownloadConflictDialogView,
  type DownloadConflictPolicy,
} from '../src/renderer/views/files/DownloadConflictDialogView';
import type { EntryVM } from '../src/renderer/views/types';
import { DetailMock } from './DetailMock';
import { entries } from './fixtures';
import type { SectionProps } from './placeholders';
import type { MockBoot } from './urlState';

const PAGE = 1000;
const PAGE_DELAY_MS = 300;
/** Simulated round trip of a dialog's request; a name containing "fail" fails. */
const ACTION_MS = 700;
const TREE_MS = 350;

type OpenDialog =
  | { kind: 'newFolder' }
  | { kind: 'rename'; key: string }
  | { kind: 'move'; keys: string[] }
  | { kind: 'uploadLink' }
  | { kind: 'downloadConflict'; keys: string[] }
  | null;

const nameOf = (key: string) => {
  const trimmed = key.endsWith('/') ? key.slice(0, -1) : key;
  return trimmed.slice(trimmed.lastIndexOf('/') + 1);
};

/** The dialog the URL opens; a move takes the URL's object, else the first object of the prefix. */
function bootDialog(boot: MockBoot | null, prefix: string): OpenDialog {
  switch (boot?.filesDialog) {
    case 'newFolder':
      return { kind: 'newFolder' };
    case 'uploadLink':
      return { kind: 'uploadLink' };
    case 'move': {
      const key = boot.object ?? entries(prefix).find((entry) => entry.kind === 'object')?.key;
      return key === undefined ? null : { kind: 'move', keys: [key] };
    }
    default:
      return null;
  }
}

const BOOT_LINK_NAME = 'report.pdf';
const BOOT_LINK_EXPIRY = 86400;

const uploadUrl = (bucket: string | undefined, prefix: string, name: string, expiry: number) =>
  `https://${bucket ?? 'bucket'}.s3.example.test/${encodeURIComponent(prefix + name.trim())}?X-Amz-Expires=${expiry}&X-Amz-Signature=mock`;

/** The fixture subfolders of a prefix, as the move dialog's tree asks for them. */
const folderChildren = (prefix: string): FolderChild[] =>
  entries(prefix)
    .filter((entry) => entry.kind === 'folder')
    .map((entry) => ({
      key: entry.key,
      label: nameOf(entry.key),
      hasChildren: entries(entry.key).some((child) => child.kind === 'folder'),
    }));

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
function FilesMock({ mockState, bucket, prefix, selection, setPrefix, setSelection, setSection, boot }: SectionProps) {
  const [sort, setSort] = useState<TableSort>(null);
  const [shown, setShown] = useState(PAGE);
  const [loadingMore, setLoadingMore] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // A URL-opened upload link shows a generated link, so the whole dialog is in view.
  const linkBooted = boot?.filesDialog === 'uploadLink';
  const [dialog, setDialog] = useState<OpenDialog>(() => bootDialog(boot, prefix));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linkName, setLinkName] = useState(linkBooted ? BOOT_LINK_NAME : '');
  const [linkExpiry, setLinkExpiry] = useState(linkBooted ? BOOT_LINK_EXPIRY : 3600);
  const [linkUrl, setLinkUrl] = useState<string | null>(() =>
    linkBooted ? uploadUrl(bucket?.name, prefix, BOOT_LINK_NAME, BOOT_LINK_EXPIRY) : null,
  );
  const [conflict, setConflict] = useState<DownloadConflictPolicy>('skip');

  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const later = useCallback((ms: number, fn: () => void) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  }, []);

  useEffect(() => {
    const live = timers.current;
    return () => {
      if (timer.current) clearTimeout(timer.current);
      live.forEach(clearTimeout);
    };
  }, []);

  const open = (next: OpenDialog) => {
    setBusy(false);
    setError(null);
    setDialog(next);
  };
  const close = () => setDialog(null);
  /** Runs a dialog's request: busy, then either an error (for a "fail" name) or done. */
  const request = (label: string, name: string, done: () => void) => {
    setBusy(true);
    setError(null);
    later(ACTION_MS, () => {
      setBusy(false);
      if (name.includes('fail')) {
        setError(`AccessDenied: ${label} refused for "${name}"`);
        return;
      }
      done();
    });
  };

  const onAction = (action: FilesAction, keys: string[]) => {
    console.info('[mock] action', action, keys);
    switch (action) {
      case 'bucketSettings':
        setSection('bucketSettings');
        break;
      case 'newFolder':
        open({ kind: 'newFolder' });
        break;
      case 'rename':
        if (keys.length === 1) open({ kind: 'rename', key: keys[0] });
        break;
      case 'move':
        if (keys.length > 0) open({ kind: 'move', keys });
        break;
      case 'uploadLink':
        setLinkName('');
        setLinkUrl(null);
        open({ kind: 'uploadLink' });
        break;
      case 'download':
        // A selection or a folder downloads into a folder: ask what to do with existing files first (R14).
        if (keys.length > 1 || keys.some((key) => key.endsWith('/'))) open({ kind: 'downloadConflict', keys });
        break;
      default:
        break;
    }
  };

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
      <DetailMock
        key={selected.key}
        entry={selected}
        bucket={bucket}
        initialTab={boot?.detailTab ?? undefined}
        onClose={() => setSelection([])}
      />
    ) : undefined;

  const view = (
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
      onUnreadableFiles={(paths) => console.info('[mock] unreadable files', paths)}
      onMove={(keys, target) => console.info('[mock] move', keys, '->', target)}
      onAction={onAction}
      detail={detail}
    />
  );

  return (
    <>
      {view}
      <NameDialogView
        open={dialog?.kind === 'newFolder' || dialog?.kind === 'rename'}
        mode={dialog?.kind === 'rename' ? 'rename' : 'newFolder'}
        initial={dialog?.kind === 'rename' ? nameOf(dialog.key) : ''}
        busy={busy}
        error={error}
        onSubmit={(name) =>
          request(dialog?.kind === 'rename' ? 'rename' : 'create folder', name, () => {
            console.info('[mock]', dialog?.kind, name);
            close();
          })
        }
        onClose={close}
      />
      <MoveDialogView
        open={dialog?.kind === 'move'}
        count={dialog?.kind === 'move' ? dialog.keys.length : 0}
        bucket={bucket?.name ?? ''}
        currentPrefix={prefix}
        movedKeys={dialog?.kind === 'move' ? dialog.keys : []}
        loadChildren={(parent) =>
          new Promise((resolve) => later(TREE_MS, () => resolve(folderChildren(parent))))
        }
        busy={busy}
        error={error}
        onMove={(target) =>
          request('move', target, () => {
            console.info('[mock] move', dialog?.kind === 'move' ? dialog.keys : [], '->', target);
            close();
          })
        }
        onClose={close}
      />
      <UploadLinkDialogView
        open={dialog?.kind === 'uploadLink'}
        prefix={prefix}
        fileName={linkName}
        onFileNameChange={(name) => {
          setLinkName(name);
          setLinkUrl(null);
        }}
        expiry={linkExpiry}
        onExpiryChange={(seconds) => {
          setLinkExpiry(seconds);
          setLinkUrl(null);
        }}
        generating={busy}
        url={linkUrl}
        error={error}
        onGenerate={() =>
          request('presign', linkName, () => setLinkUrl(uploadUrl(bucket?.name, prefix, linkName, linkExpiry)))
        }
        onCopy={() => console.info('[mock] copy upload link', linkUrl)}
        onClose={close}
      />
      <DownloadConflictDialogView
        open={dialog?.kind === 'downloadConflict'}
        value={conflict}
        onValueChange={setConflict}
        onContinue={() => {
          console.info('[mock] choose a folder, then downloadMany', {
            keys: dialog?.kind === 'downloadConflict' ? dialog.keys : [],
            conflict,
          });
          close();
        }}
        onClose={close}
      />
    </>
  );
}

/** Starts each bucket and prefix fresh: first page, no pending load. */
export function FilesSection(props: SectionProps) {
  return <FilesMock key={`${props.bucket?.name ?? ''}/${props.prefix}`} {...props} />;
}
