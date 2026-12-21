import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrixProviders } from '../../brix/BrixProviders';
import type { EntryVM } from '../types';
import { FilesView, type FilesViewProps } from './FilesView';

function object(key: string, size = 1_024): EntryVM {
  return {
    key,
    name: key.slice(key.lastIndexOf('/') + 1),
    kind: 'object',
    size,
    lastModified: '2026-01-15T08:30:00.000Z',
  };
}

function folder(key: string): EntryVM {
  const trimmed = key.slice(0, -1);
  return { key, name: trimmed.slice(trimmed.lastIndexOf('/') + 1) + '/', kind: 'folder', size: null, lastModified: null };
}

const rootEntries: EntryVM[] = [
  folder('über/'),
  folder('docs/'),
  object('Quartalsbericht Q3 (final).pdf', 2_480_113),
  object('README.md'),
  object('notes with spaces.txt'),
];

function baseProps(overrides: Partial<FilesViewProps> = {}): FilesViewProps {
  return {
    bucket: 'prod-logs',
    prefix: '',
    entries: rootEntries,
    state: 'ready',
    hasMore: false,
    loadingMore: false,
    onEndReached: vi.fn(),
    sort: null,
    onSortChange: vi.fn(),
    selectedKeys: [],
    onSelectedKeysChange: vi.fn(),
    onOpen: vi.fn(),
    onNavigate: vi.fn(),
    onDropFiles: vi.fn(),
    onUnreadableFiles: vi.fn(),
    onMove: vi.fn(),
    onAction: vi.fn(),
    ...overrides,
  };
}

function renderFiles(overrides: Partial<FilesViewProps> = {}) {
  const props = baseProps(overrides);
  const utils = render(
    <BrixProviders language="en">
      <FilesView {...props} />
    </BrixProviders>,
  );
  return { props, ...utils };
}

/** Owns the selection the way the container will, so clicks on the boxes take effect. */
function SelectingFiles(props: FilesViewProps) {
  const [selected, setSelected] = useState<string[]>([]);
  return <FilesView {...props} selectedKeys={selected} onSelectedKeysChange={setSelected} />;
}

/** A DataTransfer stand-in that keeps what a drag writes, for jsdom. */
function fakeTransfer() {
  const data = new Map<string, string>();
  return {
    get types() {
      return [...data.keys()];
    },
    items: [],
    files: [],
    dropEffect: 'none',
    effectAllowed: 'all',
    setData: (type: string, value: string) => void data.set(type, value),
    getData: (type: string) => data.get(type) ?? '',
    clearData: () => data.clear(),
    setDragImage: () => undefined,
  };
}

/** The table row whose name is `text` (a drag also pictures the name in its preview chip). */
function rowOf(text: string): HTMLElement {
  const row = screen
    .getAllByText(text)
    .map((el) => el.closest('tr'))
    .find((tr): tr is HTMLTableRowElement => tr !== null);
  if (!row) throw new Error(`no row for ${text}`);
  return row;
}

describe('FilesView', () => {
  it('shows the bucket and each prefix level as crumbs, and a crumb navigates to its prefix', async () => {
    const { props } = renderFiles({ prefix: 'logs/2026/', entries: [object('logs/2026/a.log')] });
    const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(trail).getByRole('link', { name: 'prod-logs' })).toBeInTheDocument();
    expect(within(trail).getByRole('link', { name: 'logs' })).toBeInTheDocument();
    expect(within(trail).getByText('2026')).toHaveAttribute('aria-current', 'page');

    await userEvent.click(within(trail).getByRole('link', { name: 'logs' }));
    expect(props.onNavigate).toHaveBeenCalledWith('logs/');
    await userEvent.click(within(trail).getByRole('link', { name: 'prod-logs' }));
    expect(props.onNavigate).toHaveBeenLastCalledWith('');
  });

  it('keeps crumbs with unicode, spaces and + unchanged', async () => {
    const { props } = renderFiles({ prefix: 'über/a b+c/d/', entries: [] });
    const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });
    await userEvent.click(within(trail).getByRole('link', { name: 'a b+c' }));
    expect(props.onNavigate).toHaveBeenCalledWith('über/a b+c/');
  });

  it('draws only a window of the rows for 5,000 entries', () => {
    const many = Array.from({ length: 5000 }, (_, i) => object(`logs/app-${String(i).padStart(5, '0')}.log`));
    const { container } = renderFiles({ prefix: 'logs/', entries: many, hasMore: false });
    expect(container.querySelectorAll('tr').length).toBeLessThan(200);
  });

  it('shows Download, Move and Delete for a selection of two rows', async () => {
    const props = baseProps();
    render(
      <BrixProviders language="en">
        <SelectingFiles {...props} />
      </BrixProviders>,
    );
    expect(screen.queryByRole('button', { name: 'Download' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('checkbox', { name: 'Select README.md' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select notes with spaces.txt' }));

    const bar = screen.getByRole('group', { name: 'Selection actions' });
    expect(within(bar).getByRole('button', { name: 'Move…' })).toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: 'Delete' })).toBeInTheDocument();
    await userEvent.click(within(bar).getByRole('button', { name: 'Download' }));
    expect(props.onAction).toHaveBeenCalledWith('download', ['README.md', 'notes with spaces.txt']);
  });

  it('says that only the loaded entries are selected while more pages remain', () => {
    const selectedKeys = rootEntries.map((entry) => entry.key);
    const { unmount } = renderFiles({ hasMore: true, selectedKeys });
    const bar = screen.getByRole('group', { name: 'Selection actions' });
    expect(within(bar).getByText('5 loaded entries selected — more load as you scroll')).toBeInTheDocument();
    unmount();

    renderFiles({ hasMore: false, selectedKeys });
    expect(screen.queryByText(/loaded entries selected/)).not.toBeInTheDocument();
  });

  it('does not claim a partial select-all when only some loaded rows are selected', () => {
    renderFiles({ hasMore: true, selectedKeys: ['README.md'] });
    expect(screen.queryByText(/loaded entries selected/)).not.toBeInTheDocument();
  });

  it('deletes a selection only after the confirm dialog, naming the count and the first key', async () => {
    const props = baseProps();
    render(
      <BrixProviders language="en">
        <SelectingFiles {...props} />
      </BrixProviders>,
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select README.md' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select notes with spaces.txt' }));
    const bar = screen.getByRole('group', { name: 'Selection actions' });

    await userEvent.click(within(bar).getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete README.md and 1 more item?' });
    expect(props.onAction).not.toHaveBeenCalledWith('delete', expect.anything());
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(props.onAction).not.toHaveBeenCalledWith('delete', expect.anything());

    await userEvent.click(within(bar).getByRole('button', { name: 'Delete' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    expect(props.onAction).toHaveBeenCalledWith('delete', ['README.md', 'notes with spaces.txt']);
    expect(props.onAction).toHaveBeenCalledTimes(1);
  });

  it('deletes from the row menu only after confirming, with the old object and folder texts', async () => {
    const { props } = renderFiles();
    await userEvent.pointer({ keys: '[MouseRight]', target: rowOf('Quartalsbericht Q3 (final).pdf') });
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete Quartalsbericht Q3 (final).pdf?' });
    expect(props.onAction).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(props.onAction).toHaveBeenCalledWith('delete', ['Quartalsbericht Q3 (final).pdf']);

    await userEvent.pointer({ keys: '[MouseRight]', target: rowOf('über/') });
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    expect(await screen.findByRole('alertdialog', { name: 'Delete folder über/ and all its contents?' })).toBeInTheDocument();
  });

  it('navigates into a folder row and opens an object row when activated', async () => {
    const { props } = renderFiles();
    await userEvent.click(screen.getByText('über/'));
    expect(props.onNavigate).toHaveBeenCalledWith('über/');
    await userEvent.click(screen.getByText('README.md'));
    expect(props.onOpen).toHaveBeenCalledWith(rootEntries[3]);
  });

  it('asks for a refresh on F5', () => {
    const { props } = renderFiles();
    const event = fireEvent.keyDown(screen.getByText('README.md'), { key: 'F5' });
    expect(event).toBe(false); // default prevented
    expect(props.onAction).toHaveBeenCalledWith('refresh', []);
  });

  it('renders the key "Quartalsbericht Q3 (final).pdf" verbatim', () => {
    renderFiles();
    expect(screen.getByText('Quartalsbericht Q3 (final).pdf')).toBeInTheDocument();
  });

  it('renders an empty state with an upload action for state "empty"', async () => {
    const { props } = renderFiles({ state: 'empty', entries: [] });
    expect(screen.getByRole('heading', { name: 'This folder is empty' })).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('files-empty-upload'));
    expect(props.onAction).toHaveBeenCalledWith('upload', []);
  });

  it('renders an error state whose retry asks for a refresh', async () => {
    const { props } = renderFiles({ state: 'error', entries: [] });
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(props.onAction).toHaveBeenCalledWith('refresh', []);
  });

  it('sends the header actions through onAction', async () => {
    const { props } = renderFiles({ prefix: 'docs/', entries: [object('docs/guide.md')] });
    await userEvent.click(screen.getByRole('button', { name: 'Upload files' }));
    expect(props.onAction).toHaveBeenCalledWith('upload', []);
    await userEvent.click(screen.getByRole('button', { name: 'New folder' }));
    expect(props.onAction).toHaveBeenCalledWith('newFolder', []);
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(props.onAction).toHaveBeenCalledWith('refresh', []);
    await userEvent.click(screen.getByRole('button', { name: 'Bucket settings' }));
    expect(props.onAction).toHaveBeenCalledWith('bucketSettings', []);
  });

  it('moves a dragged row onto a folder row, keys unchanged', () => {
    const { props } = renderFiles();
    const transfer = fakeTransfer();
    fireEvent.dragStart(rowOf('Quartalsbericht Q3 (final).pdf'), { dataTransfer: transfer });
    const target = rowOf('über/');
    fireEvent.dragEnter(target, { dataTransfer: transfer });
    fireEvent.dragOver(target, { dataTransfer: transfer });
    fireEvent.drop(target, { dataTransfer: transfer });
    expect(props.onMove).toHaveBeenCalledWith(['Quartalsbericht Q3 (final).pdf'], 'über/');
  });

  it('asks to select a bucket when none is chosen', () => {
    renderFiles({ bucket: null, entries: [] });
    expect(screen.getByText('Select a bucket')).toBeInTheDocument();
  });

  it('lays out the detail beside the table when given', () => {
    renderFiles({ detail: <div>Detail</div> });
    const aside = screen.getByRole('complementary', { name: 'Details' });
    expect(within(aside).getByText('Detail')).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(aside.contains(screen.getByRole('table'))).toBe(false);
  });

  it('draws no detail column without a detail', () => {
    renderFiles();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('moves rows dropped on an ancestor crumb, and not on the current crumb', () => {
    const { props } = renderFiles({ prefix: 'docs/', entries: [object('docs/guide.md')] });
    const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });

    const current = within(trail).getByText('docs');
    const toCurrent = fakeTransfer();
    fireEvent.dragStart(rowOf('guide.md'), { dataTransfer: toCurrent });
    fireEvent.dragEnter(current, { dataTransfer: toCurrent });
    expect(fireEvent.dragOver(current, { dataTransfer: toCurrent })).toBe(true); // not taken
    fireEvent.drop(current, { dataTransfer: toCurrent });
    fireEvent.dragEnd(rowOf('guide.md'), { dataTransfer: toCurrent });
    expect(props.onMove).not.toHaveBeenCalled();

    const parent = within(trail).getByRole('link', { name: 'prod-logs' });
    const toParent = fakeTransfer();
    fireEvent.dragStart(rowOf('guide.md'), { dataTransfer: toParent });
    fireEvent.dragEnter(parent, { dataTransfer: toParent });
    expect(fireEvent.dragOver(parent, { dataTransfer: toParent })).toBe(false); // taken
    fireEvent.drop(parent, { dataTransfer: toParent });
    expect(props.onMove).toHaveBeenCalledWith(['docs/guide.md'], '');
  });

  it('does not move a folder onto itself', () => {
    const { props } = renderFiles();
    const transfer = fakeTransfer();
    fireEvent.dragStart(rowOf('über/'), { dataTransfer: transfer });
    const self = rowOf('über/');
    fireEvent.dragEnter(self, { dataTransfer: transfer });
    fireEvent.dragOver(self, { dataTransfer: transfer });
    fireEvent.drop(self, { dataTransfer: transfer });
    expect(props.onMove).not.toHaveBeenCalled();
  });

  it('asks for the next page only while there is more', () => {
    const few = rootEntries;
    const { props, unmount } = renderFiles({ entries: few, hasMore: true });
    expect(props.onEndReached).toHaveBeenCalled();
    unmount();
    const { props: done } = renderFiles({ entries: few, hasMore: false });
    expect(done.onEndReached).not.toHaveBeenCalled();
  });

  it('shows the loading row and no entries for state "loading"', () => {
    const { props } = renderFiles({ state: 'loading', hasMore: true });
    expect(screen.getAllByText('Loading data…').length).toBeGreaterThan(0);
    expect(screen.queryByText('README.md')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'This folder is empty' })).not.toBeInTheDocument();
    expect(props.onEndReached).not.toHaveBeenCalled();
  });
});
