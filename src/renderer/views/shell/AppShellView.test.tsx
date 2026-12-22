import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { writeDragItems } from '@noix-dev/brix-core';
import userEvent from '@testing-library/user-event';
import type { TreeNavRow } from '@noix-dev/brix-react';
import { BrixProviders } from '../../brix/BrixProviders';
import type { AccountVM, TaskVM } from '../types';
import { DRAG_SOURCE, ENTRY_KIND } from '../files/drag';
import { AppShellView, TASK_CLEAR_DONE_AFTER_MS, type AppShellViewProps } from './AppShellView';

const accounts: AccountVM[] = [
  { id: 'a1', label: 'Production AWS', provider: 'aws', region: 'eu-central-1' },
  { id: 'a2', label: 'Hetzner Storage', provider: 'hetzner', region: 'fsn1' },
];

const tree: TreeNavRow[] = [
  { key: 'media', label: 'media', unloaded: true },
  { key: 'website', label: 'website', unloaded: true },
];

function renderShell(overrides: Partial<AppShellViewProps> = {}) {
  const props: AppShellViewProps = {
    accounts,
    accountId: 'a1',
    onAccountChange: vi.fn(),
    tree,
    onTreeSelect: vi.fn(),
    onTreeLoadChildren: vi.fn(),
    onAddAccount: vi.fn(),
    onTreeMove: vi.fn(),
    onTreeDropFiles: vi.fn(),
    onTreeUnreadableFiles: vi.fn(),
    onCreateBucket: vi.fn(),
    section: 'files',
    onSectionChange: vi.fn(),
    tasks: [],
    taskHandlers: {
      onCancel: vi.fn(),
      onRetry: vi.fn(),
      onRemove: vi.fn(),
      onClearFinished: vi.fn(),
    },
    children: <p>section content</p>,
    ...overrides,
  };
  render(
    <BrixProviders language="en">
      <AppShellView {...props} />
    </BrixProviders>,
  );
  return props;
}

// jsdom lacks the layout APIs Radix Select calls when its list opens.
Element.prototype.scrollIntoView ??= () => undefined;
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => undefined;

describe('AppShellView', () => {
  it('renders the section items and no bucket-scoped items', () => {
    renderShell();
    const nav = screen.getByRole('navigation', { name: /main/i });
    for (const name of ['Dashboard', 'Files', 'Sync', 'Accounts', 'Settings']) {
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument();
    }
    for (const name of [/cors/i, /object lock/i, /versioning/i]) {
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument();
    }
    expect(screen.getByText('section content')).toBeInTheDocument();
  });

  it('renders the logo and app title above the account select', () => {
    renderShell();
    expect(screen.getByText('S3 Manager')).toBeInTheDocument();
  });

  it('calls onAccountChange when another account is chosen', async () => {
    const props = renderShell();
    await userEvent.click(screen.getByRole('combobox', { name: 'Account' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Hetzner Storage' }));
    expect(props.onAccountChange).toHaveBeenCalledWith('a2');
  });

  it('ends the account select with Add account, which calls onAddAccount and keeps the account', async () => {
    const props = renderShell();
    await userEvent.click(screen.getByRole('combobox', { name: 'Account' }));
    const options = await screen.findAllByRole('option');
    expect(options.at(-1)).toHaveTextContent('+ Add account');
    await userEvent.click(options.at(-1)!);
    expect(props.onAddAccount).toHaveBeenCalledTimes(1);
    expect(props.onAccountChange).not.toHaveBeenCalled();
  });

  it('offers Create bucket under the bucket tree while an account is chosen', async () => {
    const props = renderShell();
    const create = screen.getByRole('button', { name: '+ Create bucket' });
    expect(screen.getByRole('tree').compareDocumentPosition(create) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(create);
    expect(props.onCreateBucket).toHaveBeenCalledTimes(1);
  });

  it('hides Create bucket without an account', () => {
    renderShell({ accountId: null });
    expect(screen.queryByRole('button', { name: '+ Create bucket' })).not.toBeInTheDocument();
  });

  it('shows the copyright with the current year in the sidebar footer', () => {
    renderShell();
    const copyright = screen.getByText(`© ${new Date().getFullYear()} S3 Manager`);
    // In the sidebar column, after the section nav.
    const link = screen.getByRole('link', { name: 'Settings' });
    expect(link.compareDocumentPosition(copyright) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('section content').compareDocumentPosition(copyright) & Node.DOCUMENT_POSITION_FOLLOWING).toBeFalsy();
  });

  it('puts the bucket tree before the section nav', () => {
    renderShell();
    const tree = screen.getByRole('tree');
    const link = screen.getByRole('link', { name: 'Dashboard' });
    expect(tree.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('marks the current section', () => {
    renderShell({ section: 'sync' });
    expect(screen.getByRole('link', { name: 'Sync' })).toHaveAttribute('aria-current', 'page');
  });

  it('calls onSectionChange when a section item is pressed', async () => {
    const props = renderShell();
    await userEvent.click(screen.getByRole('link', { name: 'Sync' }));
    expect(props.onSectionChange).toHaveBeenCalledWith('sync');
  });

  it('asks for the children of a bucket row when it opens', async () => {
    const props = renderShell();
    screen.getByRole('treeitem', { name: 'media' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(props.onTreeLoadChildren).toHaveBeenCalledWith('media');
  });

  it('selects a tree row by key', async () => {
    const props = renderShell();
    await userEvent.click(screen.getByRole('treeitem', { name: 'website' }));
    expect(props.onTreeSelect).toHaveBeenCalledWith('website');
  });

  it('shows a running task in the tray', async () => {
    const tasks: TaskVM[] = [
      { id: 't1', kind: 'download', label: 'archive.tar.gz', state: 'running', loaded: 10, total: 100 },
    ];
    renderShell({ tasks });
    await userEvent.click(screen.getByRole('button', { name: /1 running/i }));
    expect(screen.getByText('archive.tar.gz')).toBeInTheDocument();
  });

  it('shows files done of total for a multi-file task', async () => {
    const tasks: TaskVM[] = [
      { id: 't2', kind: 'download', label: 'docs/', state: 'running', loaded: 10, total: 100, filesDone: 3, filesTotal: 10 },
    ];
    renderShell({ tasks });
    await userEvent.click(screen.getByRole('button', { name: /1 running/i }));
    expect(screen.getByText(/3\/10 files/)).toBeInTheDocument();
  });

  it('groups the tray by state and caps a long group, so a folder upload does not flood it', async () => {
    const tasks: TaskVM[] = Array.from({ length: 12 }, (_, i) => ({
      id: `u${i}`, kind: 'upload' as const, label: `dir/f${i}.txt`, state: i < 4 ? ('running' as const) : ('queued' as const), loaded: 0, total: null,
    }));
    renderShell({ tasks });
    await userEvent.click(screen.getByRole('button', { name: /running/i }));
    expect(screen.getByText('dir/f0.txt')).toBeInTheDocument();
    expect(screen.queryByText('dir/f11.txt')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show all 8' })).toBeInTheDocument();
  });

  it('clears a done task from the tray after a while, never a failed one', () => {
    vi.useFakeTimers();
    try {
      const tasks: TaskVM[] = [
        { id: 'ok', kind: 'upload', label: 'a.txt', state: 'done', loaded: 1, total: 1 },
        { id: 'bad', kind: 'upload', label: 'b.txt', state: 'failed', loaded: 0, total: null, error: 'x' },
      ];
      const props = renderShell({ tasks });
      act(() => vi.advanceTimersByTime(TASK_CLEAR_DONE_AFTER_MS));
      expect(props.taskHandlers.onRemove).toHaveBeenCalledWith('ok');
      expect(props.taskHandlers.onRemove).not.toHaveBeenCalledWith('bad');
    } finally {
      vi.useRealTimers();
    }
  });

  it('offers the callers tree row actions in the row menu', async () => {
    const handler = vi.fn();
    renderShell({ treeRowActions: (row) => [{ label: 'Bucket settings', handler: () => handler(row.key) }] });
    const row = screen.getByText('media');
    await userEvent.pointer({ keys: '[MouseRight]', target: row });
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Bucket settings' }));
    expect(handler).toHaveBeenCalledWith('media');
  });
});

/** A DataTransfer stand-in that keeps what a drag writes, for jsdom. */
function fakeTransfer(files: File[] = []) {
  const data = new Map<string, string>();
  return {
    get types() {
      return files.length > 0 ? ['Files', ...data.keys()] : [...data.keys()];
    },
    items: [],
    files,
    dropEffect: 'none',
    effectAllowed: 'all',
    setData: (type: string, value: string) => void data.set(type, value),
    getData: (type: string) => data.get(type) ?? '',
    clearData: () => data.clear(),
    setDragImage: () => undefined,
  };
}

/** A drag of file-list entries, as FilesView starts it. */
function entryDrag(keys: string[]) {
  const transfer = fakeTransfer();
  writeDragItems({ dataTransfer: transfer } as unknown as DragEvent, {
    source: DRAG_SOURCE,
    items: keys.map((key) => ({ id: key, kind: ENTRY_KIND, label: key })),
  });
  return transfer;
}

/** The tree row labelled `label` (an open row's accessible name also takes in its children). */
function treeRow(label: string): HTMLElement {
  const row = screen
    .getAllByText(label)
    .map((el) => el.closest<HTMLElement>('[role="treeitem"]'))
    .find((el): el is HTMLElement => el !== null);
  if (!row) throw new Error(`no tree row ${label}`);
  return row;
}

/** Drags over a tree row and drops; returns whether the row took the drag. */
function dropOn(label: string, transfer: ReturnType<typeof fakeTransfer>): boolean {
  const row = treeRow(label);
  fireEvent.dragEnter(row, { dataTransfer: transfer });
  const taken = !fireEvent.dragOver(row, { dataTransfer: transfer });
  fireEvent.drop(row, { dataTransfer: transfer });
  return taken;
}

const nestedTree: TreeNavRow[] = [
  { key: 'media', label: 'media' },
  { key: 'media/photos/', label: 'photos', parentKey: 'media' },
  { key: 'media/photos/2026/', label: '2026', parentKey: 'media/photos/' },
  { key: 'media/docs/', label: 'docs', parentKey: 'media' },
  { key: 'website', label: 'website', unloaded: true },
];

async function renderNested(overrides: Partial<AppShellViewProps> = {}) {
  const props = renderShell({ tree: nestedTree, currentTreeKey: 'media/docs/', ...overrides });
  for (const label of ['media', 'photos']) {
    const row = treeRow(label);
    if (row.getAttribute('aria-expanded') !== 'false') continue;
    row.focus();
    await userEvent.keyboard('{ArrowRight}');
  }
  await waitFor(() => expect(treeRow('2026')).toBeInTheDocument());
  return props;
}

/** A transfer item whose file entry reads (or fails to read) like an engine's. */
function entryItem(name: string, readable: boolean) {
  return {
    kind: 'file',
    getAsFile: () => null,
    webkitGetAsEntry: () => ({
      isFile: true,
      isDirectory: false,
      name,
      fullPath: `/${name}`,
      file: (done: (f: File) => void, fail: (e: unknown) => void) =>
        readable ? done(new File(['x'], name)) : fail(new Error('denied')),
    }),
  };
}

describe('AppShellView tree drop', () => {
  it('reports the files of a desktop drop it could not read', async () => {
    const props = await renderNested();
    const transfer = { ...fakeTransfer([new File(['x'], 'x.txt')]), items: [entryItem('good.txt', true), entryItem('bad.txt', false)] };
    dropOn('photos', transfer as unknown as ReturnType<typeof fakeTransfer>);
    await waitFor(() => expect(props.onTreeUnreadableFiles).toHaveBeenCalledWith(['bad.txt']));
    expect(props.onTreeDropFiles).toHaveBeenCalledWith([expect.objectContaining({ path: 'good.txt' })], 'photos/');
  });

  it('moves dragged entries onto a folder row of the selected bucket with typed keys and prefix', async () => {
    const props = await renderNested();
    expect(dropOn('photos', entryDrag(['docs/a b+c.txt', 'docs/über/']))).toBe(true);
    expect(props.onTreeMove).toHaveBeenCalledWith(['docs/a b+c.txt', 'docs/über/'], 'photos/');
  });

  it('moves onto the bucket row as the bucket root', async () => {
    const props = await renderNested();
    expect(dropOn('media', entryDrag(['docs/a.txt']))).toBe(true);
    expect(props.onTreeMove).toHaveBeenCalledWith(['docs/a.txt'], '');
  });

  it('refuses rows of another bucket', async () => {
    const props = await renderNested();
    expect(dropOn('website', entryDrag(['docs/a.txt']))).toBe(false);
    expect(dropOn('website', fakeTransfer([new File(['x'], 'x.txt')]))).toBe(false);
    expect(props.onTreeMove).not.toHaveBeenCalled();
    expect(props.onTreeDropFiles).not.toHaveBeenCalled();
  });

  it('refuses a dragged folder itself and rows inside its subtree', async () => {
    const props = await renderNested({ currentTreeKey: 'media' });
    expect(dropOn('photos', entryDrag(['photos/']))).toBe(false);
    expect(dropOn('2026', entryDrag(['photos/']))).toBe(false);
    expect(props.onTreeMove).not.toHaveBeenCalled();
  });

  it('refuses plain-text drags', async () => {
    const props = await renderNested();
    const text = fakeTransfer();
    text.setData('text/plain', 'docs/a.txt');
    expect(dropOn('photos', text)).toBe(false);
    expect(props.onTreeMove).not.toHaveBeenCalled();
    expect(props.onTreeDropFiles).not.toHaveBeenCalled();
  });

  it('hands desktop files dropped on a row of the selected bucket to onTreeDropFiles', async () => {
    const props = await renderNested();
    const file = new File(['hello'], 'hello.txt');
    expect(dropOn('photos', fakeTransfer([file]))).toBe(true);
    await waitFor(() => expect(props.onTreeDropFiles).toHaveBeenCalledTimes(1));
    expect(props.onTreeDropFiles).toHaveBeenCalledWith([{ file, path: 'hello.txt' }], 'photos/');
    expect(props.onTreeMove).not.toHaveBeenCalled();
  });

  it('takes nothing without a selected bucket', async () => {
    const props = renderShell({ tree: nestedTree, currentTreeKey: undefined });
    expect(dropOn('media', entryDrag(['docs/a.txt']))).toBe(false);
    expect(props.onTreeMove).not.toHaveBeenCalled();
  });
});
