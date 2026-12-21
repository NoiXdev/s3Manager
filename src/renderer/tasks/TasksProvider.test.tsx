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
