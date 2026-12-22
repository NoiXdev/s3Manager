import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { writeDragItems } from '@noix-dev/brix-core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App } from './App';
import { AppProviders } from './AppProviders';
import { useTasks, type TasksApi } from './tasks/TasksProvider';
import { DRAG_SOURCE, ENTRY_KIND } from './views/files/drag';

// jsdom lacks the layout APIs Radix Select calls when its list opens.
Element.prototype.scrollIntoView ??= () => undefined;
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => undefined;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const awsProd = { id: 'a', label: 'AWS prod', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'AK', forcePathStyle: false, createdAt: 1 };

type S3 = Record<string, ReturnType<typeof vi.fn>> & { accounts: Record<string, ReturnType<typeof vi.fn>> };
let s3: S3;
let downloadProgress: (p: { taskId: string; loaded: number; total: number | null; filesDone?: number; filesTotal?: number }) => void;
let tasksApi: TasksApi;

function TasksProbe() {
  tasksApi = useTasks();
  return null;
}

beforeEach(() => {
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
  s3 = {
    accounts: {
      list: vi.fn().mockResolvedValue({ ok: true, data: [awsProd] }),
      create: vi.fn().mockResolvedValue({ ok: true, data: { ...awsProd, id: 'n', label: 'New acc' } }),
      test: vi.fn().mockResolvedValue({ ok: true, data: true }),
      remove: vi.fn().mockResolvedValue({ ok: true, data: true }),
    },
    listBuckets: vi.fn().mockResolvedValue({ ok: true, data: ['assets'] }),
    createBucket: vi.fn().mockResolvedValue({ ok: true, data: true }),
    listObjects: vi.fn().mockResolvedValue({ ok: true, data: { folders: [], files: [{ name: 'logo.png', key: 'logo.png', size: 5, lastModified: null, storageClass: null, etag: null }], nextToken: null } }),
    headObject: vi.fn().mockResolvedValue({ ok: true, data: { size: 5, contentType: 'image/png', lastModified: null, storageClass: null, etag: null, metadata: {} } }),
    objectVisibility: vi.fn().mockResolvedValue({ ok: true, data: 'private' }),
    presignGet: vi.fn().mockResolvedValue({ ok: true, data: 'https://signed/x' }),
    deleteObject: vi.fn().mockResolvedValue({ ok: true, data: 1 }),
    moveObject: vi.fn().mockResolvedValue({ ok: true, data: true }),
    getDropPath: vi.fn((f: File) => `/local/${f.name}`),
    uploadObject: vi.fn().mockResolvedValue({ ok: true, data: { key: 'logo.png' } }),
    downloadObject: vi.fn(() => new Promise(() => {})),
    transferCancel: vi.fn().mockResolvedValue({ ok: true, data: { cancelled: true } }),
    onUploadProgress: vi.fn(() => () => {}),
    onDownloadProgress: vi.fn((cb) => {
      downloadProgress = cb;
      return () => {};
    }),
    getBucketCors: vi.fn().mockResolvedValue({ ok: true, data: [] }),
    putBucketCors: vi.fn().mockResolvedValue({ ok: true, data: true }),
    deleteBucketCors: vi.fn().mockResolvedValue({ ok: true, data: true }),
    getObjectLockConfig: vi.fn().mockResolvedValue({ ok: true, data: { enabled: false, defaultRetention: null } }),
    putObjectLockConfig: vi.fn().mockResolvedValue({ ok: true, data: true }),
    getBucketVersioning: vi.fn().mockResolvedValue({ ok: true, data: { status: 'Unversioned' } }),
    putBucketVersioning: vi.fn().mockResolvedValue({ ok: true, data: true }),
    onSyncProgress: vi.fn(() => () => {}),
    getSettings: vi.fn().mockResolvedValue({ ok: true, data: { presignExpirySeconds: 3600, theme: 'system' } }),
    setSettings: vi.fn().mockResolvedValue({ ok: true, data: { presignExpirySeconds: 3600, theme: 'system' } }),
    getAppInfo: vi.fn().mockResolvedValue({ ok: true, data: { version: '0.0.0', encryptionAvailable: true, accountCount: 1 } }),
  } as unknown as S3;
  (window as unknown as { s3: unknown }).s3 = s3;
});

function renderApp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AppProviders>
        <TasksProbe />
        <App />
      </AppProviders>
    </QueryClientProvider>,
  );
}

const accountTrigger = () => screen.getByRole('combobox', { name: 'Account' });

async function chooseAccount(name: string) {
  await userEvent.click(accountTrigger());
  await userEvent.click(await screen.findByRole('option', { name }));
}

async function openFiles() {
  await chooseAccount('AWS prod');
  await userEvent.click(await screen.findByRole('treeitem', { name: 'assets' }));
}

describe('App — shell', () => {
  it('lists the accounts, shows the buckets of the chosen one in the tree and opens Files for a bucket', async () => {
    renderApp();
    await chooseAccount('AWS prod');
    expect(accountTrigger()).toHaveTextContent('AWS prod');
    await userEvent.click(await screen.findByRole('treeitem', { name: 'assets' }));
    expect(screen.getByRole('link', { name: 'Files' })).toHaveAttribute('aria-current', 'page');
    expect(await screen.findByText('logo.png')).toBeInTheDocument();
    expect(s3.listObjects).toHaveBeenCalledWith(expect.objectContaining({ accountId: 'a', bucket: 'assets', prefix: '' }));
  });

  it('opens the detail panel for a file', async () => {
    renderApp();
    await openFiles();
    await userEvent.click(await screen.findByText('logo.png'));
    expect(await screen.findByRole('tab', { name: 'Details' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'logo.png' })).toBeInTheDocument();
    expect((await screen.findAllByText('Private')).length).toBeGreaterThan(0);
  });

  it('shows a toast after copying a presigned URL from the metadata panel', async () => {
    renderApp();
    await openFiles();
    await userEvent.click(await screen.findByText('logo.png'));
    await userEvent.click(await screen.findByRole('button', { name: 'Copy URL' }));
    expect(await screen.findByText('Signed URL copied')).toBeInTheDocument();
  });

  it('adds an account from the account select and selects it', async () => {
    renderApp();
    await userEvent.click(accountTrigger());
    await userEvent.click(await screen.findByRole('option', { name: '+ Add account' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add account' });
    await userEvent.type(within(dialog).getByLabelText('Label'), 'New acc');
    await userEvent.type(within(dialog).getByLabelText('Region'), 'eu-central-1');
    await userEvent.type(within(dialog).getByLabelText('Access key ID'), 'AK2');
    await userEvent.type(within(dialog).getByLabelText('Secret access key'), 'secret');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add account' }));
    await waitFor(() =>
      expect(s3.accounts.create).toHaveBeenCalledWith({
        label: 'New acc',
        provider: 'amazon-s3',
        region: 'eu-central-1',
        accessKeyId: 'AK2',
        secretAccessKey: 'secret',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add account' })).not.toBeInTheDocument());
    expect(s3.listBuckets).toHaveBeenCalledWith('n');
  });

  it('keeps the account dialog open, shows the error and selects nothing when creating fails', async () => {
    s3.accounts.create.mockResolvedValue({ ok: false, error: { code: 'X', message: 'boom' } });
    renderApp();
    await chooseAccount('AWS prod');
    await userEvent.click(accountTrigger());
    await userEvent.click(await screen.findByRole('option', { name: '+ Add account' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add account' });
    await userEvent.type(within(dialog).getByLabelText('Label'), 'New acc');
    await userEvent.type(within(dialog).getByLabelText('Region'), 'eu-central-1');
    await userEvent.type(within(dialog).getByLabelText('Access key ID'), 'AK2');
    await userEvent.type(within(dialog).getByLabelText('Secret access key'), 'secret');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add account' }));
    expect(await screen.findByText('boom')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Add account' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Account', hidden: true })).toHaveTextContent('AWS prod');
  });

  it('creates nothing when the account dialog is closed without saving', async () => {
    renderApp();
    await userEvent.click(accountTrigger());
    await userEvent.click(await screen.findByRole('option', { name: '+ Add account' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add account' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(s3.accounts.create).not.toHaveBeenCalled();
    expect(accountTrigger()).not.toHaveTextContent('AWS prod');
  });

  it('lists a folder row with its prefix and returns to the bucket root on the bucket row', async () => {
    s3.listObjects.mockImplementation(async ({ prefix }: { prefix: string }) => ({
      ok: true,
      data: {
        folders: prefix === '' ? [{ name: 'img/', prefix: 'img/' }] : [],
        files: [],
        nextToken: null,
      },
    }));
    renderApp();
    await chooseAccount('AWS prod');
    const bucketRow = await screen.findByRole('treeitem', { name: 'assets' });
    bucketRow.focus();
    await userEvent.keyboard('{ArrowRight}');
    await userEvent.click(await screen.findByRole('treeitem', { name: 'img' }));
    await waitFor(() =>
      expect(s3.listObjects).toHaveBeenCalledWith(expect.objectContaining({ bucket: 'assets', prefix: 'img/' })),
    );
    s3.listObjects.mockClear();
    await userEvent.click(screen.getByRole('treeitem', { name: /^assets/ }));
    await waitFor(() =>
      expect(s3.listObjects).toHaveBeenCalledWith(expect.objectContaining({ bucket: 'assets', prefix: '' })),
    );
  });

  it('tests the connection from the account dialog with the form values', async () => {
    renderApp();
    await userEvent.click(accountTrigger());
    await userEvent.click(await screen.findByRole('option', { name: '+ Add account' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add account' });
    await userEvent.type(within(dialog).getByLabelText('Label'), 'New acc');
    await userEvent.type(within(dialog).getByLabelText('Region'), 'eu-central-1');
    await userEvent.type(within(dialog).getByLabelText('Access key ID'), 'AK2');
    await userEvent.type(within(dialog).getByLabelText('Secret access key'), 'secret');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Test connection' }));
    expect(s3.accounts.test).toHaveBeenCalledWith({
      label: 'New acc',
      provider: 'amazon-s3',
      region: 'eu-central-1',
      accessKeyId: 'AK2',
      secretAccessKey: 'secret',
    });
    expect(await within(dialog).findByText('Connection OK')).toBeInTheDocument();
  });

  it('creates a bucket and selects it', async () => {
    renderApp();
    await chooseAccount('AWS prod');
    await userEvent.click(await screen.findByRole('button', { name: '+ Create bucket' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText('Bucket name'), 'new-bucket');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create bucket' }));
    await waitFor(() =>
      expect(s3.createBucket).toHaveBeenCalledWith({ accountId: 'a', bucket: 'new-bucket', objectLock: false, versioning: false }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Bucket created')).toBeInTheDocument();
    await waitFor(() =>
      expect(s3.listObjects).toHaveBeenCalledWith(expect.objectContaining({ accountId: 'a', bucket: 'new-bucket' })),
    );
  });

  it('shows a failed bucket creation inside the dialog and keeps it open', async () => {
    s3.createBucket.mockResolvedValue({ ok: false, error: { code: 'BucketAlreadyExists', message: 'taken' } });
    renderApp();
    await chooseAccount('AWS prod');
    await userEvent.click(await screen.findByRole('button', { name: '+ Create bucket' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText('Bucket name'), 'new-bucket');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create bucket' }));
    expect(await within(dialog).findByText(/BucketAlreadyExists: taken/)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

/** A DataTransfer stand-in for dropping on a tree row. */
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

function treeTransfer(files: File[] = []) {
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

describe('App — tree drops', () => {
  async function openTreeWithFolder() {
    s3.listObjects.mockImplementation(async ({ prefix }: { prefix: string }) => ({
      ok: true,
      data:
        prefix === ''
          ? {
              folders: [{ name: 'img/', prefix: 'img/' }],
              files: [{ name: 'a.txt', key: 'a.txt', size: 5, lastModified: null, storageClass: null, etag: null }],
              nextToken: null,
            }
          : { folders: [], files: [], nextToken: null },
    }));
    renderApp();
    await openFiles();
    await screen.findByText('a.txt');
    const bucketRow = screen.getByRole('treeitem', { name: /^assets/ });
    bucketRow.focus();
    await userEvent.keyboard('{ArrowRight}');
    return await screen.findByRole('treeitem', { name: 'img' });
  }

  function dropOnRow(row: HTMLElement, transfer: ReturnType<typeof treeTransfer>) {
    fireEvent.dragEnter(row, { dataTransfer: transfer });
    fireEvent.dragOver(row, { dataTransfer: transfer });
    fireEvent.drop(row, { dataTransfer: transfer });
  }

  it('moves file-list entries dropped on a folder row into that folder', async () => {
    const row = await openTreeWithFolder();
    // Nothing sits at the destination yet.
    s3.headObject.mockResolvedValue({ ok: false, error: { code: 'NotFound', message: 'missing' } });
    const transfer = treeTransfer();
    writeDragItems({ dataTransfer: transfer } as unknown as DragEvent, {
      source: DRAG_SOURCE,
      items: [{ id: 'a.txt', kind: ENTRY_KIND, label: 'a.txt' }],
    });
    dropOnRow(row, transfer);
    await waitFor(() =>
      expect(s3.moveObject).toHaveBeenCalledWith({ accountId: 'a', bucket: 'assets', sourceKey: 'a.txt', destKey: 'img/a.txt' }),
    );
  });

  it('warns about desktop files dropped on a folder row that could not be read', async () => {
    const row = await openTreeWithFolder();
    const transfer = { ...treeTransfer([new File(['x'], 'x.txt')]), items: [entryItem('bad.txt', false)] };
    dropOnRow(row, transfer as unknown as ReturnType<typeof treeTransfer>);
    expect(await screen.findByText('1 file could not be read')).toBeInTheDocument();
    expect(s3.uploadObject).not.toHaveBeenCalled();
  });

  it('uploads desktop files dropped on a folder row into that folder', async () => {
    const row = await openTreeWithFolder();
    dropOnRow(row, treeTransfer([new File(['x'], 'hello.txt')]));
    await waitFor(() => expect(s3.uploadObject).toHaveBeenCalledWith(expect.objectContaining({ bucket: 'assets', key: 'img/hello.txt' })));
  });
});

describe('App — task tray', () => {
  async function startDownload() {
    renderApp();
    await act(async () => {
      tasksApi.download({ accountId: 'a', bucket: 'assets', key: 'big.iso' });
    });
    await userEvent.click(await screen.findByRole('button', { name: /1 running/i }));
  }

  it('shows the files readout when progress carries filesDone/filesTotal', async () => {
    await startDownload();
    const taskId = s3.downloadObject.mock.calls[0][0].taskId;
    act(() => downloadProgress({ taskId, loaded: 10, total: 100, filesDone: 3, filesTotal: 10 }));
    expect(await screen.findByText(/3\/10 files/)).toBeInTheDocument();
  });

  it('shows no percentage while the total is unknown', async () => {
    await startDownload();
    const taskId = s3.downloadObject.mock.calls[0][0].taskId;
    act(() => downloadProgress({ taskId, loaded: 2048, total: null }));
    expect(await screen.findByText('big.iso')).toBeInTheDocument();
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
    const bar = screen.getByRole('progressbar', { hidden: true });
    expect(bar).not.toHaveAttribute('aria-valuenow');
  });

  it('cancels a running transfer through the tray', async () => {
    await startDownload();
    const taskId = s3.downloadObject.mock.calls[0][0].taskId;
    await userEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(s3.transferCancel).toHaveBeenCalledWith({ taskId });
  });
});

describe('App — sections', () => {
  it('renders the Settings screen for the Settings section', async () => {
    renderApp();
    await userEvent.click(screen.getByRole('link', { name: 'Settings' }));
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(await screen.findByLabelText('Default link expiry')).toBeInTheDocument();
  });

  it('opens the Accounts screen from the Accounts nav item', async () => {
    renderApp();
    await userEvent.click(screen.getByRole('link', { name: 'Accounts' }));
    expect(await screen.findByRole('heading', { name: 'Accounts' })).toBeInTheDocument();
  });

  it('opens the bucket settings from the bucket row menu', async () => {
    renderApp();
    await chooseAccount('AWS prod');
    await userEvent.pointer({ keys: '[MouseRight]', target: await screen.findByText('assets') });
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Bucket settings' }));
    expect(await screen.findByRole('heading', { name: 'assets settings' })).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'CORS configuration' })).toBeInTheDocument();
    await waitFor(() => expect(s3.getBucketVersioning).toHaveBeenCalledWith({ accountId: 'a', bucket: 'assets' }));
    expect(screen.getByRole('link', { name: 'Files' })).toHaveAttribute('aria-current', 'page');
  });

  it('goes back from the bucket settings to the files of the same bucket', async () => {
    renderApp();
    await chooseAccount('AWS prod');
    await userEvent.pointer({ keys: '[MouseRight]', target: await screen.findByText('assets') });
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Bucket settings' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Back to files' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'assets settings' })).not.toBeInTheDocument());
    expect(await screen.findByText('logo.png')).toBeInTheDocument();
  });

  it('shows Files, not a blank page, when the account is switched on the bucket settings', async () => {
    s3.accounts.list.mockResolvedValue({ ok: true, data: [awsProd, { ...awsProd, id: 'h', label: 'Hetzner' }] });
    renderApp();
    await chooseAccount('AWS prod');
    await userEvent.pointer({ keys: '[MouseRight]', target: await screen.findByText('assets') });
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Bucket settings' }));
    expect(await screen.findByRole('heading', { name: 'assets settings' })).toBeInTheDocument();
    await chooseAccount('Hetzner');
    expect(await screen.findByText('Select a bucket')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'assets settings' })).not.toBeInTheDocument();
  });

  it('clears the selected account when it is removed in Accounts', async () => {
    renderApp();
    await chooseAccount('AWS prod');
    await screen.findByRole('treeitem', { name: 'assets' });
    await userEvent.click(screen.getByRole('link', { name: 'Accounts' }));
    s3.accounts.list.mockResolvedValue({ ok: true, data: [] });
    await userEvent.click(await screen.findByRole('button', { name: 'Actions for AWS prod' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Remove' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove account' }));
    await waitFor(() => expect(s3.accounts.remove).toHaveBeenCalledWith('a'));
    await userEvent.click(screen.getByRole('link', { name: 'Files' }));
    expect(accountTrigger()).not.toHaveTextContent('AWS prod');
    expect(screen.queryByRole('treeitem', { name: 'assets' })).not.toBeInTheDocument();
    expect(await screen.findByText('Select a bucket')).toBeInTheDocument();
  });

  it('shows the dashboard and click-through opens a bucket in the Files view', async () => {
    renderApp();
    await userEvent.click(screen.getByRole('link', { name: 'Dashboard' }));
    await userEvent.click(await screen.findByRole('button', { name: 'assets' }));
    expect(screen.getByRole('link', { name: 'Files' })).toHaveAttribute('aria-current', 'page');
    expect(await screen.findByText('logo.png')).toBeInTheDocument();
    expect(accountTrigger()).toHaveTextContent('AWS prod');
  });

  it('opens the account dialog from the empty dashboard', async () => {
    s3.accounts.list = vi.fn().mockResolvedValue({ ok: true, data: [] });
    renderApp();
    await userEvent.click(screen.getByRole('link', { name: 'Dashboard' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Add account' }));
    expect(await screen.findByRole('dialog', { name: 'Add account' })).toBeInTheDocument();
  });

  it('shows the Sync screen when the Sync nav item is clicked', async () => {
    renderApp();
    await userEvent.click(screen.getByRole('link', { name: 'Sync' }));
    expect(await screen.findByRole('tab', { name: 'Bucket → Bucket' })).toBeInTheDocument();
  });

  it('keeps a running sync visible (and uncancelled) after navigating away and back', async () => {
    s3.selectSyncDirectory = vi.fn().mockResolvedValue({ ok: true, data: '/data' });
    s3.localSyncPlan = vi.fn().mockResolvedValue({ ok: true, data: { toCopy: 1, upToDate: 0, bytesToCopy: 10, sample: [] } });
    s3.localSyncRun = vi.fn(() => new Promise(() => {}));
    s3.cancelSync = vi.fn().mockResolvedValue({ ok: true, data: true });

    renderApp();
    await userEvent.click(screen.getByRole('link', { name: 'Sync' }));
    await userEvent.click(await screen.findByRole('tab', { name: 'Local ↔ Bucket' }));
    await userEvent.click(screen.getByRole('button', { name: 'Choose folder…' }));
    await screen.findByText('/data');
    await userEvent.click(screen.getByRole('combobox', { name: 'Bucket account' }));
    await userEvent.click(await screen.findByRole('option', { name: 'AWS prod' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'Bucket bucket' }));
    await userEvent.click(await screen.findByRole('option', { name: 'assets' }));
    await userEvent.click(screen.getByRole('button', { name: 'Preview' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Run sync' }));
    expect(await screen.findByText('Listing…')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('link', { name: 'Settings' }));
    await userEvent.click(screen.getByRole('link', { name: 'Sync' }));

    expect(await screen.findByText('Listing…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(s3.cancelSync).not.toHaveBeenCalled();
  });
});

describe('App — update check', () => {
  it('shows a toast when a due startup check finds an update', async () => {
    s3.getSettings = vi.fn().mockResolvedValue({ ok: true, data: { presignExpirySeconds: 3600, theme: 'system', autoCheckUpdates: true, lastUpdateCheckAt: null } });
    s3.setSettings = vi.fn().mockResolvedValue({ ok: true, data: {} });
    s3.checkForUpdate = vi.fn().mockResolvedValue({ ok: true, data: { currentVersion: '1.0.0', latestVersion: '2.0.0', updateAvailable: true, releaseUrl: 'https://example/r' } });
    renderApp();
    expect(await screen.findByText('Update available: 2.0.0')).toBeInTheDocument();
  });

  it('does not auto-check when the last check was recent', async () => {
    s3.getSettings = vi.fn().mockResolvedValue({ ok: true, data: { presignExpirySeconds: 3600, theme: 'system', autoCheckUpdates: true, lastUpdateCheckAt: Date.now() } });
    s3.checkForUpdate = vi.fn();
    renderApp();
    await screen.findByRole('link', { name: 'Files' });
    expect(s3.checkForUpdate).not.toHaveBeenCalled();
  });
});
