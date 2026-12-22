import { useState, type ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '../i18n';

vi.mock('../lib/notify', () => ({
  notify: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), fromError: vi.fn() },
}));
import { notify } from '../lib/notify';
import { TasksProvider, useTasks, type TasksApi } from './TasksProvider';

type Deferred<T> = { promise: Promise<T>; resolve: (v: T) => void };
function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

let api: TasksApi;
function Probe() {
  api = useTasks();
  const [, setSelected] = useState('a/b');
  return <ul><button onClick={() => setSelected('c/d')}>switch</button>{api.tasks.map((t) => <li key={t.id} data-testid="task">{`${t.label}|${t.state}|${t.loaded}`}</li>)}</ul>;
}

let client: QueryClient;
let uploadProgress: (p: { uploadId: string; loaded: number; total: number | null }) => void;
let downloadProgress: (p: { taskId: string; loaded: number; total: number | null; filesDone?: number; filesTotal?: number }) => void;
let syncProgress: (p: Record<string, unknown>) => void;
let s3: Record<string, ReturnType<typeof vi.fn>>;

function mount() {
  client = new QueryClient();
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}><TasksProvider>{children}</TasksProvider></QueryClientProvider>
  );
  return render(<Probe />, { wrapper: Wrapper });
}

const dropped = (path: string) => ({ file: new File(['x'], path.split('/').pop()!), path });
const rows = () => screen.queryAllByTestId('task').map((n) => n.textContent);

beforeEach(() => {
  vi.clearAllMocks();
  s3 = {
    uploadObject: vi.fn(() => new Promise(() => {})),
    downloadObject: vi.fn(() => new Promise(() => {})),
    downloadMany: vi.fn(() => new Promise(() => {})),
    transferCancel: vi.fn().mockResolvedValue({ ok: true, data: { cancelled: true } }),
    getDropPath: vi.fn((f: File) => `/local/${f.name}`),
    onUploadProgress: vi.fn((cb) => { uploadProgress = cb; return () => {}; }),
    onDownloadProgress: vi.fn((cb) => { downloadProgress = cb; return () => {}; }),
    runSync: vi.fn(() => new Promise(() => {})),
    localSyncRun: vi.fn(() => new Promise(() => {})),
    cancelSync: vi.fn().mockResolvedValue({ ok: true, data: { cancelled: true } }),
    onSyncProgress: vi.fn((cb) => { syncProgress = cb; return () => {}; }),
  };
  (window as unknown as { s3: unknown }).s3 = s3;
});

describe('TasksProvider uploads', () => {
  it('starts one running task per file with prefix + path as key and the drop path as filePath', () => {
    mount();
    act(() => api.upload({ accountId: 'a', bucket: 'b', prefix: 'docs/', files: [dropped('x/one.txt'), dropped('two.txt')] }));
    expect(s3.uploadObject).toHaveBeenCalledTimes(2);
    expect(s3.uploadObject.mock.calls[0][0]).toMatchObject({
      accountId: 'a', bucket: 'b', key: 'docs/x/one.txt', filePath: '/local/one.txt',
    });
    expect(s3.uploadObject.mock.calls[1][0]).toMatchObject({ key: 'docs/two.txt', filePath: '/local/two.txt' });
    const ids = s3.uploadObject.mock.calls.map((c) => c[0].uploadId);
    expect(new Set(ids).size).toBe(2);
    expect(rows()).toEqual(['x/one.txt|running|0', 'two.txt|running|0']);
  });

  it('moves loaded when an upload progress event arrives', () => {
    mount();
    act(() => api.upload({ accountId: 'a', bucket: 'b', prefix: '', files: [dropped('one.txt'), dropped('two.txt')] }));
    const id = s3.uploadObject.mock.calls[0][0].uploadId;
    act(() => uploadProgress({ uploadId: id, loaded: 7, total: null }));
    expect(rows()).toEqual(['one.txt|running|7', 'two.txt|running|0']);
  });

  it('marks a cancelled upload cancelled and still invalidates the objects of its own account and bucket', async () => {
    mount();
    const spy = vi.spyOn(client, 'invalidateQueries');
    s3.uploadObject.mockResolvedValue({ ok: false, error: { code: 'Cancelled', message: 'Upload cancelled' } });
    act(() => api.upload({ accountId: 'a', bucket: 'b', prefix: '', files: [dropped('one.txt')] }));
    await waitFor(() => expect(rows()).toEqual(['one.txt|cancelled|0']));
    // A single PutObject may still commit after the abort, so the listing must refresh.
    expect(spy).toHaveBeenCalledWith({ queryKey: ['objects', 'a', 'b'] });
    expect(notify.fromError).not.toHaveBeenCalled();
  });

  it('invalidates the objects of the request that finished, not of a later upload or live UI state', async () => {
    const first = deferred<unknown>();
    s3.uploadObject.mockReturnValueOnce(first.promise).mockReturnValue(new Promise(() => {}));
    mount();
    const spy = vi.spyOn(client, 'invalidateQueries');
    act(() => api.upload({ accountId: 'a', bucket: 'b', prefix: '', files: [dropped('one.txt')] }));
    // The user switches account and bucket and starts another upload while the first is pending.
    act(() => api.upload({ accountId: 'c', bucket: 'd', prefix: '', files: [dropped('two.txt')] }));
    act(() => screen.getByRole('button', { name: 'switch' }).click());
    await act(async () => { first.resolve({ ok: true, data: { key: 'one.txt' } }); });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith({ queryKey: ['objects', 'a', 'b'] });
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['objects', 'c', 'd'] });
    expect(rows()).toEqual(['one.txt|done|0', 'two.txt|running|0']);
  });

  it('shows a failed upload with the error and a toast', async () => {
    mount();
    s3.uploadObject.mockResolvedValue({ ok: false, error: { code: 'AccessDenied', message: 'no' } });
    act(() => api.upload({ accountId: 'a', bucket: 'b', prefix: '', files: [dropped('one.txt')] }));
    await waitFor(() => expect(rows()).toEqual(['one.txt|failed|0']));
    expect(api.tasks[0].error).toBe('AccessDenied: no');
    expect(notify.fromError).toHaveBeenCalledWith('one.txt failed', { code: 'AccessDenied', message: 'no' });
  });

  it('cancel calls transferCancel with the task id', () => {
    mount();
    act(() => api.upload({ accountId: 'a', bucket: 'b', prefix: '', files: [dropped('one.txt')] }));
    const id = api.tasks[0].id;
    act(() => api.cancel(id));
    expect(s3.transferCancel).toHaveBeenCalledWith({ taskId: id });
  });
});

describe('TasksProvider upload queue', () => {
  const files = (n: number, dir = 'dir/') => Array.from({ length: n }, (_, i) => dropped(`${dir}f${i}.txt`));
  const done = { ok: true, data: { key: 'x' } };
  const denied = { ok: false, error: { code: 'AccessDenied', message: 'no' } };
  let pending: Deferred<unknown>[];
  const keys = () => s3.uploadObject.mock.calls.map((c) => c[0].key as string);
  const states = () => api.tasks.map((t) => t.state);
  const settleUpload = async (i: number, result: unknown = done) => {
    await act(async () => { pending[i].resolve(result); });
  };

  beforeEach(() => {
    pending = [];
    s3.uploadObject.mockImplementation(() => {
      const d = deferred<unknown>();
      pending.push(d);
      return d.promise;
    });
  });

  it('runs at most four uploads at once and starts the next one as one settles', async () => {
    mount();
    act(() => api.upload({ accountId: 'a', bucket: 'b', prefix: '', files: files(10) }));
    expect(s3.uploadObject).toHaveBeenCalledTimes(4);
    expect(keys()).toEqual(['dir/f0.txt', 'dir/f1.txt', 'dir/f2.txt', 'dir/f3.txt']);
    expect(states()).toEqual([...Array(4).fill('running'), ...Array(6).fill('queued')]);
    await settleUpload(1);
    expect(s3.uploadObject).toHaveBeenCalledTimes(5);
    expect(keys()[4]).toBe('dir/f4.txt');
    expect(states()[4]).toBe('running');
    for (let i = 0; i < 10; i++) await settleUpload(i);
    expect(s3.uploadObject).toHaveBeenCalledTimes(10);
    expect(new Set(keys()).size).toBe(10);
    expect(states()).toEqual(Array(10).fill('done'));
  });

  it('cancels a queued upload without an IPC call and never starts it', async () => {
    mount();
    act(() => api.upload({ accountId: 'a', bucket: 'b', prefix: '', files: files(6) }));
    const queued = api.tasks[4].id;
    act(() => api.cancel(queued));
    expect(s3.transferCancel).not.toHaveBeenCalled();
    expect(api.tasks[4].state).toBe('cancelled');
    await settleUpload(0);
    // The freed slot goes to the file after the cancelled one.
    expect(s3.uploadObject).toHaveBeenCalledTimes(5);
    expect(keys()[4]).toBe('dir/f5.txt');
    for (let i = 1; i < 5; i++) await settleUpload(i);
    expect(s3.uploadObject).toHaveBeenCalledTimes(5);
    expect(keys()).not.toContain('dir/f4.txt');
  });

  it('removing a queued upload drops it from the queue', async () => {
    mount();
    act(() => api.upload({ accountId: 'a', bucket: 'b', prefix: '', files: files(5) }));
    act(() => api.remove(api.tasks[4].id));
    expect(api.tasks).toHaveLength(4);
    for (let i = 0; i < 4; i++) await settleUpload(i);
    expect(s3.uploadObject).toHaveBeenCalledTimes(4);
  });

  it('keeps the queue going when an upload fails in the middle', async () => {
    mount();
    act(() => api.upload({ accountId: 'a', bucket: 'b', prefix: '', files: files(10) }));
    await settleUpload(1, denied);
    expect(s3.uploadObject).toHaveBeenCalledTimes(5);
    expect(notify.fromError).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 10; i++) await settleUpload(i);
    expect(s3.uploadObject).toHaveBeenCalledTimes(10);
    expect(states().filter((s) => s === 'failed')).toHaveLength(1);
    expect(states().filter((s) => s === 'done')).toHaveLength(9);
  });

  it('retry puts a failed upload back at the end of the queue', async () => {
    mount();
    act(() => api.upload({ accountId: 'a', bucket: 'b', prefix: '', files: files(6) }));
    await settleUpload(0, denied); // f4 takes the slot; f5 waits
    const failed = api.tasks[0].id;
    act(() => api.retry(failed));
    expect(s3.uploadObject).toHaveBeenCalledTimes(5);
    expect(api.tasks.find((t) => t.id === failed)).toBeUndefined();
    expect(api.tasks[api.tasks.length - 1]).toMatchObject({ label: 'dir/f0.txt', state: 'queued' });
    await settleUpload(1);
    expect(keys()[5]).toBe('dir/f5.txt');
    await settleUpload(2);
    expect(keys()[6]).toBe('dir/f0.txt');
  });

  it('refreshes the listing once per request, after its last file, and the tree levels under its prefix', async () => {
    mount();
    for (const key of [['tree', 'a', 'b', 'p/'], ['tree', 'a', 'b', 'p/dir/'], ['tree', 'a', 'b', ''], ['tree', 'a', 'z', 'p/']]) {
      client.setQueryData(key, []);
    }
    const spy = vi.spyOn(client, 'invalidateQueries');
    act(() => api.upload({ accountId: 'a', bucket: 'b', prefix: 'p/', files: files(6) }));
    for (let i = 0; i < 5; i++) await settleUpload(i);
    expect(spy).not.toHaveBeenCalled();
    await settleUpload(5);
    const listing = spy.mock.calls.filter(([f]) => JSON.stringify(f?.queryKey) === JSON.stringify(['objects', 'a', 'b']));
    expect(listing).toHaveLength(1);
    const invalidated = (key: unknown[]) => client.getQueryState(key)?.isInvalidated;
    expect(invalidated(['tree', 'a', 'b', 'p/'])).toBe(true);
    expect(invalidated(['tree', 'a', 'b', 'p/dir/'])).toBe(true);
    expect(invalidated(['tree', 'a', 'b', ''])).toBe(false);
    expect(invalidated(['tree', 'a', 'z', 'p/'])).toBe(false);
  });

  it('leaves the tree alone for loose files', async () => {
    mount();
    client.setQueryData(['tree', 'a', 'b', ''], []);
    act(() => api.upload({ accountId: 'a', bucket: 'b', prefix: '', files: files(2, '') }));
    await settleUpload(0);
    await settleUpload(1);
    expect(client.getQueryState(['tree', 'a', 'b', ''])?.isInvalidated).toBe(false);
  });

  it('refreshes once when the rest of a request settles after one of its files was cancelled in the queue', async () => {
    mount();
    const spy = vi.spyOn(client, 'invalidateQueries');
    const objects = () => spy.mock.calls.filter(([f]) => JSON.stringify(f?.queryKey) === JSON.stringify(['objects', 'a', 'b']));
    act(() => api.upload({ accountId: 'a', bucket: 'b', prefix: '', files: files(6) }));
    act(() => api.cancel(api.tasks[5].id));
    for (let i = 0; i < 4; i++) await settleUpload(i);
    expect(objects()).toHaveLength(0);
    await settleUpload(4);
    expect(objects()).toHaveLength(1);
  });

  it('refreshes nothing for a request that was cancelled entirely while queued', async () => {
    mount();
    const spy = vi.spyOn(client, 'invalidateQueries');
    act(() => api.upload({ accountId: 'a', bucket: 'b', prefix: '', files: files(4) }));
    act(() => api.upload({ accountId: 'c', bucket: 'd', prefix: '', files: [dropped('late.txt')] }));
    act(() => api.cancel(api.tasks[4].id));
    expect(api.tasks[4].state).toBe('cancelled');
    for (let i = 0; i < 4; i++) await settleUpload(i);
    expect(s3.uploadObject).toHaveBeenCalledTimes(4);
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['objects', 'c', 'd'] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['objects', 'a', 'b'] });
  });
});

describe('TasksProvider downloads', () => {
  it('removes the task silently when the save dialog is dismissed', async () => {
    mount();
    s3.downloadObject.mockResolvedValue({ ok: true, data: { path: null } });
    act(() => api.download({ accountId: 'a', bucket: 'b', key: 'dir/file.txt' }));
    expect(s3.downloadObject).toHaveBeenCalledWith(expect.objectContaining({ accountId: 'a', bucket: 'b', key: 'dir/file.txt' }));
    await waitFor(() => expect(rows()).toEqual([]));
    expect(notify.success).not.toHaveBeenCalled();
    expect(notify.error).not.toHaveBeenCalled();
    expect(notify.fromError).not.toHaveBeenCalled();
  });

  it('labels a download with the object name and passes the version id and task id', () => {
    mount();
    act(() => api.download({ accountId: 'a', bucket: 'b', key: 'dir/file.txt', versionId: 'v1' }));
    expect(rows()).toEqual(['file.txt|running|0']);
    expect(s3.downloadObject.mock.calls[0][0]).toMatchObject({ versionId: 'v1', taskId: api.tasks[0].id });
  });

  it('retry re-runs a failed download with the same key and replaces the failed task', async () => {
    mount();
    s3.downloadObject.mockResolvedValueOnce({ ok: false, error: { code: 'Boom', message: 'x' } });
    act(() => api.download({ accountId: 'a', bucket: 'b', key: 'dir/file.txt' }));
    await waitFor(() => expect(rows()).toEqual(['file.txt|failed|0']));
    const failedId = api.tasks[0].id;
    act(() => api.retry(failedId));
    expect(s3.downloadObject).toHaveBeenCalledTimes(2);
    expect(s3.downloadObject.mock.calls[1][0]).toMatchObject({ accountId: 'a', bucket: 'b', key: 'dir/file.txt' });
    expect(api.tasks).toHaveLength(1);
    expect(api.tasks[0].id).not.toBe(failedId);
    expect(rows()).toEqual(['file.txt|running|0']);
  });

  it('clearFinished drops finished tasks only', async () => {
    mount();
    s3.downloadObject.mockResolvedValueOnce({ ok: false, error: { code: 'Boom', message: 'x' } });
    act(() => api.download({ accountId: 'a', bucket: 'b', key: 'one.txt' }));
    await waitFor(() => expect(rows()).toEqual(['one.txt|failed|0']));
    act(() => api.download({ accountId: 'a', bucket: 'b', key: 'two.txt' }));
    act(() => api.clearFinished());
    expect(rows()).toEqual(['two.txt|running|0']);
  });
});

describe('TasksProvider bulk downloads', () => {
  const req = { accountId: 'a', bucket: 'b', basePrefix: 'p/', items: [{ key: 'p/a.txt', kind: 'object' as const }], conflict: 'skip' as const };

  it('is one task labelled with the count and receives file progress', () => {
    mount();
    act(() => api.downloadMany({ ...req, items: [...req.items, { key: 'p/dir/', kind: 'folder' as const }] }));
    expect(api.tasks).toHaveLength(1);
    expect(api.tasks[0].label).toBe('Downloading 2 items');
    const id = s3.downloadMany.mock.calls[0][0].taskId;
    act(() => downloadProgress({ taskId: id, loaded: 10, total: null, filesDone: 2, filesTotal: 5 }));
    expect(api.tasks[0]).toMatchObject({ loaded: 10, total: null, filesDone: 2, filesTotal: 5 });
  });

  it('shows one warning naming the skipped count when files conflicted', async () => {
    mount();
    s3.downloadMany.mockResolvedValue({
      ok: true, data: { dir: '/dl', count: 1, skipped: ['a.txt'], failed: [], conflicts: ['a.txt'] },
    });
    act(() => api.downloadMany(req));
    await waitFor(() => expect(rows()).toEqual(['Downloading 1 item|done|0']));
    expect(notify.warning).toHaveBeenCalledTimes(1);
    expect(notify.warning).toHaveBeenCalledWith('1 file already existed and was skipped');
    expect(notify.success).toHaveBeenCalledWith('1 item downloaded');
  });

  it('fails the task with one error toast and no success toast when some files failed', async () => {
    mount();
    s3.downloadMany.mockResolvedValue({
      ok: true, data: { dir: '/dl', count: 3, skipped: [], failed: ['p/x.txt'], conflicts: [] },
    });
    act(() => api.downloadMany(req));
    await waitFor(() => expect(api.tasks[0].state).toBe('failed'));
    expect(api.tasks[0].error).toBe('1 of 4 files could not be downloaded');
    expect(notify.error).toHaveBeenCalledTimes(1);
    expect(notify.success).not.toHaveBeenCalled();
  });

  it('a retry after some files failed fetches only those, with the same policy and folder', async () => {
    mount();
    const items = [{ key: 'p/a.txt', kind: 'object' as const, size: 5 }, { key: 'p/dir/', kind: 'folder' as const }];
    s3.downloadMany.mockResolvedValueOnce({
      ok: true, data: { dir: '/dl', count: 2, skipped: [], failed: ['p/a.txt', 'p/dir/z.txt'], conflicts: [] },
    });
    act(() => api.downloadMany({ ...req, items, conflict: 'keepBoth' }));
    await waitFor(() => expect(api.tasks[0].state).toBe('failed'));
    const firstId = s3.downloadMany.mock.calls[0][0].taskId;
    act(() => api.retry(api.tasks[0].id));
    expect(s3.downloadMany).toHaveBeenCalledTimes(2);
    expect(s3.downloadMany.mock.calls[1][0]).toMatchObject({
      basePrefix: 'p/', conflict: 'keepBoth', retryOf: firstId,
      items: [{ key: 'p/a.txt', kind: 'object', size: 5 }, { key: 'p/dir/z.txt', kind: 'object' }],
    });
    expect(rows()).toEqual(['Downloading 2 items|running|0']);
  });

  it('a retry after the whole run failed repeats the original request', async () => {
    mount();
    s3.downloadMany.mockResolvedValueOnce({ ok: false, error: { code: 'Boom', message: 'x' } });
    act(() => api.downloadMany(req));
    await waitFor(() => expect(api.tasks[0].state).toBe('failed'));
    act(() => api.retry(api.tasks[0].id));
    expect(s3.downloadMany.mock.calls[1][0]).toMatchObject({ items: req.items, conflict: 'skip' });
    expect(s3.downloadMany.mock.calls[1][0].retryOf).toBeUndefined();
  });

  it('removes the task silently when the folder dialog is dismissed', async () => {
    mount();
    s3.downloadMany.mockResolvedValue({
      ok: true, data: { dir: null, count: 0, skipped: [], failed: [], conflicts: [] },
    });
    act(() => api.downloadMany(req));
    await waitFor(() => expect(rows()).toEqual([]));
    expect(notify.success).not.toHaveBeenCalled();
    expect(notify.warning).not.toHaveBeenCalled();
  });
});

describe('TasksProvider sync runs', () => {
  const src = { accountId: 'a', bucket: 'src', prefix: 'in/' };
  const dst = { accountId: 'c', bucket: 'dst', prefix: '' };
  const bucketReq = { kind: 'bucket' as const, source: src, dest: dst };
  const localReq = { kind: 'local' as const, args: { direction: 'upload' as const, localPath: '/data', remote: dst } };
  const result = (over: Record<string, unknown> = {}) => ({ ok: true, data: { copied: 3, bytesCopied: 30, failed: [], canceled: false, ...over } });
  const start = (req: typeof bucketReq | typeof localReq = bucketReq) => {
    let promise!: Promise<unknown>;
    act(() => { promise = api.runSync(req, 'a/src → c/dst'); });
    return promise;
  };

  it('starts a running sync task whose id is the run id and publishes syncRun', () => {
    mount();
    void start();
    const call = s3.runSync.mock.calls[0][0];
    expect(call).toMatchObject({ source: src, dest: dst });
    expect(api.tasks).toHaveLength(1);
    expect(api.tasks[0]).toMatchObject({ id: call.runId, kind: 'sync', label: 'a/src → c/dst', state: 'running', loaded: 0, total: null });
    expect(api.syncRun).toMatchObject({ runId: call.runId, progress: { phase: 'listing', copied: 0 } });
    expect(api.lastSyncResult).toBeNull();
  });

  it('runs a local sync through localSyncRun with the run id', () => {
    mount();
    void start(localReq);
    expect(s3.runSync).not.toHaveBeenCalled();
    expect(s3.localSyncRun.mock.calls[0][0]).toMatchObject({ direction: 'upload', localPath: '/data', remote: dst });
    expect(api.tasks[0].id).toBe(s3.localSyncRun.mock.calls[0][0].runId);
  });

  it('maps progress onto the task and syncRun', () => {
    mount();
    void start();
    const runId = s3.runSync.mock.calls[0][0].runId;
    act(() => syncProgress({ runId, phase: 'listing', copied: 0, total: 0, bytesCopied: 0, bytesTotal: 0, failed: 0 }));
    expect(api.tasks[0]).toMatchObject({ loaded: 0, total: null });
    act(() => syncProgress({ runId, phase: 'copying', copied: 2, total: 5, bytesCopied: 100, bytesTotal: 400, failed: 0, currentKey: 'k' }));
    expect(api.tasks[0]).toMatchObject({ loaded: 100, total: 400, filesDone: 2, filesTotal: 5 });
    expect(api.syncRun?.progress).toMatchObject({ copied: 2, currentKey: 'k' });
  });

  it('ignores progress of another run', () => {
    mount();
    void start();
    act(() => syncProgress({ runId: 'other', phase: 'copying', copied: 9, total: 9, bytesCopied: 9, bytesTotal: 9, failed: 0 }));
    expect(api.tasks[0]).toMatchObject({ loaded: 0, total: null });
    expect(api.syncRun?.progress.copied).toBe(0);
  });

  it('cancel goes through cancelSync, not transferCancel', () => {
    mount();
    void start();
    const id = api.tasks[0].id;
    act(() => api.cancel(id));
    expect(s3.cancelSync).toHaveBeenCalledWith({ runId: id });
    expect(s3.transferCancel).not.toHaveBeenCalled();
  });

  it('resolves with the result, finishes the task and invalidates the destination objects', async () => {
    mount();
    const spy = vi.spyOn(client, 'invalidateQueries');
    const d = deferred<unknown>();
    s3.runSync.mockReturnValueOnce(d.promise);
    const p = start();
    await act(async () => { d.resolve(result()); });
    await expect(p).resolves.toMatchObject({ copied: 3 });
    expect(rows()).toEqual(['a/src → c/dst|done|0']);
    expect(api.syncRun).toBeNull();
    expect(api.lastSyncResult).toMatchObject({ copied: 3 });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['objects', 'c', 'dst'] });
    expect(notify.success).toHaveBeenCalledWith('Synced 3 object(s)');
  });

  it('a result with canceled: true is a cancelled task and a canceled toast', async () => {
    mount();
    const d = deferred<unknown>();
    s3.runSync.mockReturnValueOnce(d.promise);
    const p = start();
    await act(async () => { d.resolve(result({ canceled: true, copied: 1 })); });
    await expect(p).resolves.toMatchObject({ canceled: true });
    expect(rows()).toEqual(['a/src → c/dst|cancelled|0']);
    expect(api.lastSyncResult).toMatchObject({ canceled: true });
    expect(notify.warning).toHaveBeenCalledWith('Sync canceled');
    expect(notify.success).not.toHaveBeenCalled();
  });

  it('a result with failed objects fails the task with one error toast and still exposes the result', async () => {
    mount();
    const d = deferred<unknown>();
    s3.runSync.mockReturnValueOnce(d.promise);
    const p = start();
    await act(async () => { d.resolve(result({ failed: [{ key: 'x', code: 'AccessDenied', message: 'no' }] })); });
    await p;
    expect(api.tasks[0].state).toBe('failed');
    expect(notify.error).toHaveBeenCalledTimes(1);
    expect(notify.success).not.toHaveBeenCalled();
    expect(api.lastSyncResult?.failed).toHaveLength(1);
  });

  it('a failed run resolves null, shows the error and clears syncRun', async () => {
    mount();
    s3.runSync.mockResolvedValueOnce({ ok: false, error: { code: 'SyncBusy', message: 'busy' } });
    let r: unknown = 'unset';
    await act(async () => { r = await api.runSync(bucketReq, 'x'); });
    expect(r).toBeNull();
    expect(api.tasks[0]).toMatchObject({ state: 'failed', error: 'SyncBusy: busy' });
    expect(notify.fromError).toHaveBeenCalledWith('x failed', { code: 'SyncBusy', message: 'busy' });
    expect(api.syncRun).toBeNull();
    expect(api.lastSyncResult).toBeNull();
  });

  it('a Cancelled error is a cancelled task without an error toast', async () => {
    mount();
    s3.runSync.mockResolvedValueOnce({ ok: false, error: { code: 'Cancelled', message: 'x' } });
    let r: unknown = 'unset';
    await act(async () => { r = await api.runSync(bucketReq, 'x'); });
    expect(r).toBeNull();
    expect(rows()).toEqual(['x|cancelled|0']);
    expect(notify.fromError).not.toHaveBeenCalled();
  });

  it('refuses a second run while one is active', async () => {
    mount();
    void start();
    let second!: Promise<unknown>;
    act(() => { second = api.runSync(bucketReq, 'again'); });
    await expect(second).resolves.toBeNull();
    expect(s3.runSync).toHaveBeenCalledTimes(1);
    expect(api.tasks).toHaveLength(1);
  });

  it('clears the previous result when a new run starts and on clearSyncResult', async () => {
    mount();
    s3.runSync.mockResolvedValueOnce(result());
    await act(async () => { await api.runSync(bucketReq, 'one'); });
    expect(api.lastSyncResult).not.toBeNull();
    act(() => api.clearSyncResult());
    expect(api.lastSyncResult).toBeNull();
    s3.runSync.mockResolvedValueOnce(result());
    await act(async () => { await api.runSync(bucketReq, 'two'); });
    expect(api.lastSyncResult).not.toBeNull();
    void start();
    expect(api.lastSyncResult).toBeNull();
  });

  it('retry re-runs the stored request of a failed sync', async () => {
    mount();
    s3.runSync.mockResolvedValueOnce({ ok: false, error: { code: 'Boom', message: 'x' } });
    await act(async () => { await api.runSync(bucketReq, 'x'); });
    const failedId = api.tasks[0].id;
    act(() => api.retry(failedId));
    expect(s3.runSync).toHaveBeenCalledTimes(2);
    expect(s3.runSync.mock.calls[1][0]).toMatchObject({ source: src, dest: dst });
    expect(api.tasks).toHaveLength(1);
    expect(api.tasks[0].id).not.toBe(failedId);
  });

  it('keeps a failed sync in the tray and warns when its retry is refused by an active run', async () => {
    mount();
    s3.runSync.mockResolvedValueOnce({ ok: false, error: { code: 'Boom', message: 'x' } });
    await act(async () => { await api.runSync(bucketReq, 'B'); });
    const failedId = api.tasks[0].id;
    void start(); // sync A, never settles
    expect(s3.runSync).toHaveBeenCalledTimes(2);
    act(() => api.retry(failedId));
    expect(s3.runSync).toHaveBeenCalledTimes(2);
    expect(api.tasks.find((x) => x.id === failedId)).toMatchObject({ state: 'failed', label: 'B' });
    expect(api.tasks).toHaveLength(2);
    expect(notify.warning).toHaveBeenCalledWith('Another sync is running');
  });
});
