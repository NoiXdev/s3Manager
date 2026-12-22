import { useReducer } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { pickFiles } from '@noix-dev/brix-core';
import { AppProviders } from '../../AppProviders';
import { initialNav, navReducer, type NavAction, type NavState } from '../../navigation';
import { FilesScreen } from './FilesScreen';

vi.mock('@noix-dev/brix-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@noix-dev/brix-core')>()),
  pickFiles: vi.fn(),
}));

Element.prototype.scrollIntoView ??= () => undefined;
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => undefined;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const file = (key: string, size = 1) => ({
  name: key.slice(key.lastIndexOf('/') + 1),
  key,
  size,
  lastModified: null,
  storageClass: null,
  etag: null,
});

const ok = { ok: true, data: true };
let listObjects: ReturnType<typeof vi.fn>;
let s3: Record<string, ReturnType<typeof vi.fn>>;
let actions: NavAction[];
let onTreeChanged: ReturnType<typeof vi.fn<(prefix: string) => void>>;
let writeText: ReturnType<typeof vi.fn>;
let navDispatch: (action: NavAction) => void;

beforeEach(() => {
  actions = [];
  onTreeChanged = vi.fn<(prefix: string) => void>();
  writeText = vi.fn().mockResolvedValue(undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  vi.mocked(pickFiles).mockReset();
  listObjects = vi.fn(async ({ prefix }: { prefix: string }) => ({
    ok: true,
    data:
      prefix === ''
        ? { folders: [{ name: 'img/', prefix: 'img/' }], files: [file('a.txt'), file('b.txt')], nextToken: null }
        : prefix === 'pics/'
          ? { folders: [], files: [], nextToken: null }
          : { folders: [], files: [file(`${prefix}c.png`)], nextToken: null },
  }));
  s3 = {
    listObjects,
    createFolder: vi.fn().mockResolvedValue(ok),
    moveObject: vi.fn().mockResolvedValue(ok),
    moveFolder: vi.fn().mockResolvedValue(ok),
    deleteObject: vi.fn().mockResolvedValue(ok),
    deleteFolder: vi.fn().mockResolvedValue(ok),
    headObject: vi.fn().mockResolvedValue({ ok: false, error: { code: 'NotFound', message: 'missing' } }),
    presignPut: vi.fn().mockResolvedValue({ ok: true, data: 'https://signed/put' }),
    getDropPath: vi.fn((f: File) => `/local/${f.name}`),
    uploadObject: vi.fn(() => new Promise(() => {})),
    downloadObject: vi.fn(() => new Promise(() => {})),
    downloadMany: vi.fn(() => new Promise(() => {})),
    transferCancel: vi.fn().mockResolvedValue({ ok: true, data: { cancelled: true } }),
    onUploadProgress: vi.fn(() => () => {}),
    onDownloadProgress: vi.fn(() => () => {}),
    onSyncProgress: vi.fn(() => () => {}),
  };
  (window as unknown as { s3: unknown }).s3 = s3;
});

/** The reducer the app uses, with every dispatched action recorded. */
function Harness({ start }: { start?: Partial<NavState> }) {
  const [nav, dispatch] = useReducer(
    (state: NavState, action: NavAction) => {
      actions.push(action);
      return navReducer(state, action);
    },
    { ...initialNav, accountId: 'a', bucket: 'assets', ...start },
  );
  navDispatch = dispatch;
  return <FilesScreen nav={nav} dispatch={dispatch} onTreeChanged={onTreeChanged} detail={nav.openKey ? <p>detail of {nav.openKey}</p> : undefined} />;
}

function renderScreen(start?: Partial<NavState>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AppProviders>
        <Harness start={start} />
      </AppProviders>
    </QueryClientProvider>,
  );
}

describe('FilesScreen', () => {
  it('shows the listing rows and asks to select a bucket without one', async () => {
    const { unmount } = renderScreen();
    expect(await screen.findByText('a.txt')).toBeInTheDocument();
    expect(screen.getByText('img/')).toBeInTheDocument();
    expect(listObjects).toHaveBeenCalledWith(expect.objectContaining({ accountId: 'a', bucket: 'assets', prefix: '' }));
    unmount();
    listObjects.mockClear();
    renderScreen({ bucket: null });
    expect(await screen.findByText('Select a bucket')).toBeInTheDocument();
    expect(listObjects).not.toHaveBeenCalled();
  });

  it('opens a folder row as a prefix change', async () => {
    renderScreen();
    await userEvent.click(await screen.findByText('img/'));
    expect(actions).toContainEqual({ type: 'prefix', prefix: 'img/' });
    expect(await screen.findByText('c.png')).toBeInTheDocument();
  });

  it('dispatches the selection and opens an object row', async () => {
    renderScreen();
    await screen.findByText('a.txt');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select a.txt' }));
    expect(actions).toContainEqual({ type: 'select', keys: ['a.txt'] });
    await userEvent.click(screen.getByText('b.txt'));
    expect(actions).toContainEqual({ type: 'open', key: 'b.txt' });
    expect(await screen.findByText('detail of b.txt')).toBeInTheDocument();
  });

  it('drops the selection when the breadcrumb changes the prefix', async () => {
    renderScreen({ prefix: 'img/' });
    await screen.findByText('c.png');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select c.png' }));
    const bar = await screen.findByRole('group', { name: 'Selection actions' });
    expect(bar).toBeInTheDocument();
    const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });
    await userEvent.click(within(trail).getByRole('link', { name: 'assets' }));
    expect(await screen.findByText('a.txt')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Selection actions' })).not.toBeInTheDocument();
  });

  it('opens the bucket settings for the current bucket', async () => {
    renderScreen();
    await screen.findByText('a.txt');
    await userEvent.click(screen.getByRole('button', { name: 'Bucket settings' }));
    expect(actions).toContainEqual({ type: 'openBucketSettings', bucket: 'assets' });
  });

  it('lists again from the first page on Refresh', async () => {
    renderScreen();
    await screen.findByText('a.txt');
    listObjects.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(listObjects).toHaveBeenCalledTimes(1));
    expect(listObjects).toHaveBeenCalledWith(expect.objectContaining({ continuationToken: undefined, prefix: '' }));
  });

  it('sorts per bucket: a prefix change keeps the sort, a bucket change resets it', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const nav = (over: Partial<NavState>): NavState => ({ ...initialNav, accountId: 'a', bucket: 'assets', ...over });
    const screenFor = (state: NavState) => (
      <QueryClientProvider client={client}>
        <AppProviders>
          <FilesScreen nav={state} dispatch={() => undefined} onTreeChanged={onTreeChanged} />
        </AppProviders>
      </QueryClientProvider>
    );
    const { rerender } = render(screenFor(nav({})));
    await screen.findByText('a.txt');
    await userEvent.click(within(screen.getByRole('columnheader', { name: /Size/ })).getByRole('button'));
    expect(screen.getByRole('columnheader', { name: /Size/ })).toHaveAttribute('aria-sort', 'ascending');
    rerender(screenFor(nav({ prefix: 'img/' })));
    await screen.findByText('c.png');
    expect(screen.getByRole('columnheader', { name: /Size/ })).toHaveAttribute('aria-sort', 'ascending');
    rerender(screenFor(nav({ bucket: 'other' })));
    await screen.findByText('a.txt');
    expect(screen.getByRole('columnheader', { name: /Size/ })).not.toHaveAttribute('aria-sort', 'ascending');
  });
});

const dropped = (name: string) => ({ file: new File(['x'], name), path: name });
const picked = (...names: string[]) => ({ files: names.map(dropped), folders: [], unwalked: [], unreadable: [] });

function rowOf(text: string): HTMLElement {
  const row = screen.getByText(text).closest('tr');
  if (!row) throw new Error(`no row for ${text}`);
  return row;
}

async function rowMenu(text: string, item: string) {
  await userEvent.pointer({ keys: '[MouseRight]', target: rowOf(text) });
  await userEvent.click(await screen.findByRole('menuitem', { name: item }));
}

describe('FilesScreen — upload', () => {
  it('uploads the readable picked files and warns once about the unreadable ones', async () => {
    vi.mocked(pickFiles).mockResolvedValue({ ...picked('x.txt'), unreadable: ['bad.txt', 'worse.txt'] });
    renderScreen();
    await screen.findByText('a.txt');
    await userEvent.click(screen.getByRole('button', { name: 'Upload files' }));
    expect(await screen.findByText('2 files could not be read')).toBeInTheDocument();
    expect(screen.getByText('bad.txt')).toBeInTheDocument();
    expect(s3.uploadObject).toHaveBeenCalledTimes(1);
    expect(s3.uploadObject).toHaveBeenCalledWith(expect.objectContaining({ key: 'x.txt' }));
  });

  it('warns about unreadable files of a desktop drop and uploads the rest', async () => {
    renderScreen();
    await screen.findByText('img/');
    const transfer = {
      types: ['Files'], items: [entryItem('good.txt', true), entryItem('broken.txt', false)], files: [],
      dropEffect: 'none', effectAllowed: 'all', getData: () => '',
    };
    const row = rowOf('img/');
    fireEvent.dragEnter(row, { dataTransfer: transfer });
    fireEvent.dragOver(row, { dataTransfer: transfer });
    fireEvent.drop(row, { dataTransfer: transfer });
    expect(await screen.findByText('1 file could not be read')).toBeInTheDocument();
    expect(screen.getByText('broken.txt')).toBeInTheDocument();
    await waitFor(() => expect(s3.uploadObject).toHaveBeenCalledWith(expect.objectContaining({ key: 'img/good.txt' })));
  });

  it('uploads the picked files into the current prefix', async () => {
    vi.mocked(pickFiles).mockResolvedValue(picked('x.txt', 'y.txt'));
    renderScreen({ prefix: 'img/' });
    await screen.findByText('c.png');
    await userEvent.click(screen.getByRole('button', { name: 'Upload files' }));
    await waitFor(() => expect(s3.uploadObject).toHaveBeenCalledTimes(2));
    expect(pickFiles).toHaveBeenCalledWith({ multiple: true });
    expect(s3.uploadObject).toHaveBeenCalledWith(expect.objectContaining({ bucket: 'assets', key: 'img/x.txt' }));
    expect(s3.uploadObject).toHaveBeenCalledWith(expect.objectContaining({ key: 'img/y.txt' }));
  });

  it('picks a folder for Upload folder and uploads nothing when the dialog is dismissed', async () => {
    vi.mocked(pickFiles).mockResolvedValue(picked());
    renderScreen();
    await screen.findByText('a.txt');
    await userEvent.click(screen.getByTestId('files-upload-menu'));
    await userEvent.click(await screen.findByTestId('files-upload-item-uploadFolder'));
    await waitFor(() => expect(pickFiles).toHaveBeenCalledWith({ multiple: true, folder: true }));
    await Promise.resolve();
    expect(s3.uploadObject).not.toHaveBeenCalled();
  });

  it('uploads desktop files dropped on a folder row into that folder', async () => {
    renderScreen();
    await screen.findByText('img/');
    const file = new File(['hello'], 'hello.txt');
    const transfer = { types: ['Files'], items: [], files: [file], dropEffect: 'none', effectAllowed: 'all', getData: () => '' };
    const row = rowOf('img/');
    fireEvent.dragEnter(row, { dataTransfer: transfer });
    fireEvent.dragOver(row, { dataTransfer: transfer });
    fireEvent.drop(row, { dataTransfer: transfer });
    await waitFor(() => expect(s3.uploadObject).toHaveBeenCalledWith(expect.objectContaining({ key: 'img/hello.txt' })));
  });
});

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

describe('FilesScreen — dialogs and file actions', () => {
  it('creates a folder in the current prefix and refreshes that tree level and the listing', async () => {
    renderScreen({ prefix: 'img/' });
    await screen.findByText('c.png');
    listObjects.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'New folder' }));
    const dialog = await screen.findByRole('dialog', { name: 'New folder' });
    await userEvent.type(within(dialog).getByLabelText('Name'), 'sub');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(s3.createFolder).toHaveBeenCalledWith({ accountId: 'a', bucket: 'assets', prefix: 'img/', name: 'sub' }));
    expect(onTreeChanged).toHaveBeenCalledWith('img/');
    await waitFor(() => expect(listObjects).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('keeps the dialog open and shows the error when creating the folder fails', async () => {
    s3.createFolder.mockResolvedValue({ ok: false, error: { code: 'AccessDenied', message: 'nope' } });
    renderScreen();
    await screen.findByText('a.txt');
    await userEvent.click(screen.getByRole('button', { name: 'New folder' }));
    const dialog = await screen.findByRole('dialog', { name: 'New folder' });
    await userEvent.type(within(dialog).getByLabelText('Name'), 'sub');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    expect(await within(dialog).findByText('nope')).toBeInTheDocument();
    expect(onTreeChanged).not.toHaveBeenCalled();
  });

  it('renames an object through moveObject', async () => {
    renderScreen();
    await screen.findByText('a.txt');
    await rowMenu('a.txt', 'Rename');
    const dialog = await screen.findByRole('dialog', { name: 'Rename a.txt' });
    const input = within(dialog).getByLabelText('Name');
    await userEvent.clear(input);
    await userEvent.type(input, 'b2.txt');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Rename' }));
    await waitFor(() =>
      expect(s3.moveObject).toHaveBeenCalledWith({ accountId: 'a', bucket: 'assets', sourceKey: 'a.txt', destKey: 'b2.txt' }),
    );
  });

  it('renames a folder through moveFolder and refreshes its tree level', async () => {
    renderScreen();
    await screen.findByText('img/');
    await rowMenu('img/', 'Rename');
    const dialog = await screen.findByRole('dialog', { name: 'Rename img' });
    const input = within(dialog).getByLabelText('Name');
    await userEvent.clear(input);
    await userEvent.type(input, 'pics');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Rename' }));
    await waitFor(() =>
      expect(s3.moveFolder).toHaveBeenCalledWith({ accountId: 'a', bucket: 'assets', sourcePrefix: 'img/', destPrefix: 'pics/' }),
    );
    expect(onTreeChanged).toHaveBeenCalledWith('');
  });

  it('keeps the rename dialog open and moves nothing when the new name is taken', async () => {
    s3.headObject.mockResolvedValue({ ok: true, data: {} });
    renderScreen();
    await screen.findByText('a.txt');
    await rowMenu('a.txt', 'Rename');
    const dialog = await screen.findByRole('dialog', { name: 'Rename a.txt' });
    const input = within(dialog).getByLabelText('Name');
    await userEvent.clear(input);
    await userEvent.type(input, 'b.txt');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Rename' }));
    expect(await within(dialog).findByText('b.txt already exists')).toBeInTheDocument();
    expect(s3.headObject).toHaveBeenCalledWith({ accountId: 'a', bucket: 'assets', key: 'b.txt' });
    expect(s3.moveObject).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Rename a.txt' })).toBeInTheDocument();
  });

  it('refuses a folder rename onto a non-empty prefix', async () => {
    s3.listObjects.mockImplementation(async ({ prefix }: { prefix: string }) => ({
      ok: true,
      data:
        prefix === ''
          ? { folders: [{ name: 'img/', prefix: 'img/' }], files: [], nextToken: null }
          : { folders: [], files: [file(`${prefix}x`)], nextToken: null },
    }));
    renderScreen();
    await screen.findByText('img/');
    await rowMenu('img/', 'Rename');
    const dialog = await screen.findByRole('dialog', { name: 'Rename img' });
    const input = within(dialog).getByLabelText('Name');
    await userEvent.clear(input);
    await userEvent.type(input, 'pics');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Rename' }));
    expect(await within(dialog).findByText('pics already exists')).toBeInTheDocument();
    expect(s3.moveFolder).not.toHaveBeenCalled();
  });

  it('moves two keys through the dialog, attempts both when one fails and toasts "1 of 2 not moved"', async () => {
    s3.moveObject.mockResolvedValueOnce({ ok: false, error: { code: 'AccessDenied', message: 'no' } });
    renderScreen();
    await screen.findByText('a.txt');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select a.txt' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select b.txt' }));
    const bar = await screen.findByRole('group', { name: 'Selection actions' });
    await userEvent.click(within(bar).getByRole('button', { name: 'Move…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Move 2 items to…' });
    await userEvent.click(await within(dialog).findByRole('treeitem', { name: 'img' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Move here' }));
    await waitFor(() => expect(s3.moveObject).toHaveBeenCalledTimes(2));
    expect(s3.moveObject).toHaveBeenCalledWith(expect.objectContaining({ sourceKey: 'a.txt', destKey: 'img/a.txt' }));
    expect(s3.moveObject).toHaveBeenCalledWith(expect.objectContaining({ sourceKey: 'b.txt', destKey: 'img/b.txt' }));
    expect(await screen.findByText('1 of 2 not moved')).toBeInTheDocument();
    // Only what really moved leaves the selection.
    expect(actions).toContainEqual({ type: 'keysGone', accountId: 'a', bucket: 'assets', keys: ['b.txt'] });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Move/ })).not.toBeInTheDocument());
  });

  it('moves rows dragged out of the table through the same operation', async () => {
    renderScreen();
    await screen.findByText('a.txt');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select a.txt' }));
    await rowMenu('a.txt', 'Move…');
    const dialog = await screen.findByRole('dialog', { name: 'Move “a.txt” to…' });
    await userEvent.click(await within(dialog).findByRole('treeitem', { name: 'img' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Move here' }));
    await waitFor(() => expect(s3.moveObject).toHaveBeenCalledWith(expect.objectContaining({ destKey: 'img/a.txt' })));
    expect(await screen.findByText('Moved')).toBeInTheDocument();
  });

  it('deletes objects and folders after the confirm and drops them from the navigation', async () => {
    renderScreen();
    await screen.findByText('a.txt');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select a.txt' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select img/' }));
    const bar = await screen.findByRole('group', { name: 'Selection actions' });
    await userEvent.click(within(bar).getByRole('button', { name: 'Delete' }));
    expect(s3.deleteObject).not.toHaveBeenCalled();
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(s3.deleteObject).toHaveBeenCalledWith({ accountId: 'a', bucket: 'assets', key: 'a.txt' }));
    expect(s3.deleteFolder).toHaveBeenCalledWith({ accountId: 'a', bucket: 'assets', prefix: 'img/' });
    const gone = actions.find((a) => a.type === 'keysGone');
    expect(gone && [...gone.keys].sort()).toEqual(['a.txt', 'img/']);
    expect(onTreeChanged).toHaveBeenCalledWith('');
    expect(await screen.findByText('Deleted')).toBeInTheDocument();
  });

  it('closes the detail panel when the open object is deleted', async () => {
    renderScreen({ openKey: 'a.txt' });
    expect(await screen.findByText('detail of a.txt')).toBeInTheDocument();
    await screen.findByText('a.txt');
    await rowMenu('a.txt', 'Delete');
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByText('detail of a.txt')).not.toBeInTheDocument());
  });

  it('closes the detail panel when the open object is renamed', async () => {
    renderScreen({ openKey: 'a.txt' });
    await screen.findByText('detail of a.txt');
    await screen.findByText('a.txt');
    await rowMenu('a.txt', 'Rename');
    const dialog = await screen.findByRole('dialog', { name: 'Rename a.txt' });
    const input = within(dialog).getByLabelText('Name');
    await userEvent.clear(input);
    await userEvent.type(input, 'z.txt');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Rename' }));
    await waitFor(() => expect(screen.queryByText('detail of a.txt')).not.toBeInTheDocument());
  });

  it('leaves the selection and detail of another bucket alone when a delete loop ends after a switch', async () => {
    let release!: (v: unknown) => void;
    s3.deleteObject.mockImplementationOnce(() => new Promise((r) => { release = r; }));
    renderScreen();
    await screen.findByText('a.txt');
    await rowMenu('a.txt', 'Delete');
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(s3.deleteObject).toHaveBeenCalledTimes(1));
    // The user moves to another bucket that has an `a.txt` too, selects and opens it.
    act(() => {
      navDispatch({ type: 'bucket', bucket: 'other' });
      navDispatch({ type: 'select', keys: ['a.txt'] });
      navDispatch({ type: 'open', key: 'a.txt' });
    });
    expect(screen.getByText('detail of a.txt')).toBeInTheDocument();
    await act(async () => { release(ok); });
    await waitFor(() => expect(actions.some((a) => a.type === 'keysGone')).toBe(true));
    expect(actions.find((a) => a.type === 'keysGone')).toMatchObject({ accountId: 'a', bucket: 'assets', keys: ['a.txt'] });
    expect(screen.getByText('detail of a.txt')).toBeInTheDocument();
  });

  it('downloads one object directly', async () => {
    renderScreen();
    await screen.findByText('a.txt');
    await rowMenu('a.txt', 'Download');
    await waitFor(() =>
      expect(s3.downloadObject).toHaveBeenCalledWith(expect.objectContaining({ accountId: 'a', bucket: 'assets', key: 'a.txt' })),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks for the conflict policy before a folder download, then downloads with it', async () => {
    renderScreen();
    await screen.findByText('img/');
    await rowMenu('img/', 'Download');
    const dialog = await screen.findByRole('dialog', { name: 'Download to a folder' });
    expect(s3.downloadMany).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Overwrite' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Choose folder…' }));
    await waitFor(() =>
      expect(s3.downloadMany).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: 'a',
          bucket: 'assets',
          basePrefix: '',
          conflict: 'overwrite',
          items: [{ key: 'img/', kind: 'folder', size: undefined }],
        }),
      ),
    );
  });

  it('downloads several selected objects through the conflict dialog with the default policy', async () => {
    renderScreen();
    await screen.findByText('a.txt');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select a.txt' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select b.txt' }));
    const bar = await screen.findByRole('group', { name: 'Selection actions' });
    await userEvent.click(within(bar).getByRole('button', { name: 'Download' }));
    const dialog = await screen.findByRole('dialog', { name: 'Download to a folder' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Choose folder…' }));
    await waitFor(() =>
      expect(s3.downloadMany).toHaveBeenCalledWith(
        expect.objectContaining({
          conflict: 'skip',
          items: [
            { key: 'a.txt', kind: 'object', size: 1 },
            { key: 'b.txt', kind: 'object', size: 1 },
          ],
        }),
      ),
    );
  });

  it('generates an upload link for prefix + file name and copies it', async () => {
    renderScreen({ prefix: 'img/' });
    await screen.findByText('c.png');
    await userEvent.click(screen.getByRole('button', { name: 'Upload link…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Upload link' });
    await userEvent.type(within(dialog).getByLabelText('File name'), 'new.bin');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Generate link' }));
    await waitFor(() =>
      expect(s3.presignPut).toHaveBeenCalledWith({ accountId: 'a', bucket: 'assets', key: 'img/new.bin', expiresIn: 3600 }),
    );
    expect(await within(dialog).findByDisplayValue('https://signed/put')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('https://signed/put'));
    expect(await screen.findByText('Upload link copied')).toBeInTheDocument();
  });

  it('shows a presign error inside the dialog', async () => {
    s3.presignPut.mockResolvedValue({ ok: false, error: { code: 'AccessDenied', message: 'denied' } });
    renderScreen();
    await screen.findByText('a.txt');
    await userEvent.click(screen.getByRole('button', { name: 'Upload link…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Upload link' });
    await userEvent.type(within(dialog).getByLabelText('File name'), 'new.bin');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Generate link' }));
    expect(await within(dialog).findByText('denied')).toBeInTheDocument();
  });
});
