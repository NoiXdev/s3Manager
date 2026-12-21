import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { notify } from '../../lib/notify';
import { useFileOps } from './useFileOps';

vi.mock('../../lib/notify', () => ({
  notify: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), fromError: vi.fn() },
}));

const ok = { ok: true, data: true };
const notFound = { ok: false, error: { code: 'NotFound', message: 'missing' } };
const emptyList = { ok: true, data: { folders: [], files: [], nextToken: null } };
const denied = { ok: false, error: { code: 'AccessDenied', message: 'no' } };

let s3: Record<string, ReturnType<typeof vi.fn>>;
let onKeysGone: ReturnType<typeof vi.fn<(keys: string[], scope: { accountId: string; bucket: string }) => void>>;
const SCOPE = { accountId: 'a', bucket: 'assets' };
let onTreeChanged: ReturnType<typeof vi.fn<(prefix: string) => void>>;
let client: QueryClient;

beforeEach(() => {
  vi.clearAllMocks();
  s3 = {
    moveObject: vi.fn().mockResolvedValue(ok),
    moveFolder: vi.fn().mockResolvedValue(ok),
    deleteObject: vi.fn().mockResolvedValue(ok),
    deleteFolder: vi.fn().mockResolvedValue(ok),
    headObject: vi.fn().mockResolvedValue(notFound),
    listObjects: vi.fn().mockResolvedValue(emptyList),
  };
  (window as unknown as { s3: unknown }).s3 = s3;
  onKeysGone = vi.fn<(keys: string[], scope: { accountId: string; bucket: string }) => void>();
  onTreeChanged = vi.fn<(prefix: string) => void>();
  client = new QueryClient();
});

function setup() {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useFileOps('a', 'assets', { onKeysGone, onTreeChanged }), { wrapper });
}

describe('useFileOps', () => {
  it('moves objects and folders under the target and reports them gone', async () => {
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const { result } = setup();
    await act(() => result.current.move(['a.txt', 'docs/img/'], 'pics/'));
    expect(s3.moveObject).toHaveBeenCalledWith({ accountId: 'a', bucket: 'assets', sourceKey: 'a.txt', destKey: 'pics/a.txt' });
    expect(s3.moveFolder).toHaveBeenCalledWith({
      accountId: 'a',
      bucket: 'assets',
      sourcePrefix: 'docs/img/',
      destPrefix: 'pics/img/',
    });
    expect(onKeysGone).toHaveBeenCalledWith(['a.txt', 'docs/img/'], SCOPE);
    expect(onTreeChanged).toHaveBeenCalledWith('pics/');
    expect(onTreeChanged).toHaveBeenCalledWith('docs/');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['objects', 'a', 'assets'] });
    expect(notify.success).toHaveBeenCalledTimes(1);
    expect(notify.error).not.toHaveBeenCalled();
  });

  it('attempts every move when one fails and names the failed count in one toast', async () => {
    s3.moveObject.mockResolvedValueOnce(denied);
    const { result } = setup();
    await act(() => result.current.move(['a.txt', 'b.txt'], 'pics/'));
    expect(s3.moveObject).toHaveBeenCalledTimes(2);
    expect(notify.error).toHaveBeenCalledTimes(1);
    expect(notify.error).toHaveBeenCalledWith('1 of 2 not moved', 'AccessDenied: no');
    expect(notify.success).not.toHaveBeenCalled();
    expect(onKeysGone).toHaveBeenCalledWith(['b.txt'], SCOPE);
  });

  it('treats a rejected call like a failed result', async () => {
    s3.moveObject.mockRejectedValueOnce(new Error('offline'));
    const { result } = setup();
    await act(() => result.current.move(['a.txt', 'b.txt'], 'pics/'));
    expect(s3.moveObject).toHaveBeenCalledTimes(2);
    expect(notify.error).toHaveBeenCalledWith('1 of 2 not moved', 'offline');
  });

  it('skips entries that would not change place or move a folder into itself', async () => {
    const { result } = setup();
    await act(() => result.current.move(['docs/a.txt', 'docs/', 'x.txt'], 'docs/'));
    expect(s3.moveObject).toHaveBeenCalledTimes(1);
    expect(s3.moveObject).toHaveBeenCalledWith(expect.objectContaining({ sourceKey: 'x.txt', destKey: 'docs/x.txt' }));
    expect(s3.moveFolder).not.toHaveBeenCalled();
  });

  it('refuses a move onto an existing object, still moves the rest and reports only the moved key', async () => {
    s3.headObject.mockImplementation(async ({ key }: { key: string }) =>
      key === 'pics/a.txt' ? { ok: true, data: {} } : notFound,
    );
    const { result } = setup();
    await act(() => result.current.move(['a.txt', 'b.txt'], 'pics/'));
    expect(s3.moveObject).toHaveBeenCalledTimes(1);
    expect(s3.moveObject).toHaveBeenCalledWith(expect.objectContaining({ sourceKey: 'b.txt', destKey: 'pics/b.txt' }));
    expect(notify.error).toHaveBeenCalledWith('1 of 2 not moved', 'a.txt already exists');
    expect(onKeysGone).toHaveBeenCalledWith(['b.txt'], SCOPE);
  });

  it('refuses a folder move onto a non-empty prefix', async () => {
    s3.listObjects.mockResolvedValue({ ok: true, data: { folders: [], files: [{ key: 'pics/img/x' }], nextToken: null } });
    const { result } = setup();
    await act(() => result.current.move(['docs/img/'], 'pics/'));
    expect(s3.listObjects).toHaveBeenCalledWith({ accountId: 'a', bucket: 'assets', prefix: 'pics/img/' });
    expect(s3.moveFolder).not.toHaveBeenCalled();
    expect(notify.error).toHaveBeenCalledWith('1 of 1 not moved', 'img already exists');
    expect(onKeysGone).not.toHaveBeenCalled();
  });

  it('refuses an item when the existence check fails for another reason', async () => {
    s3.headObject.mockResolvedValue(denied);
    const { result } = setup();
    await act(() => result.current.move(['a.txt'], 'pics/'));
    expect(s3.moveObject).not.toHaveBeenCalled();
    expect(notify.error).toHaveBeenCalledWith('1 of 1 not moved', 'AccessDenied: no');
  });

  it('deletes objects and folders, keeps going after a failure and reports only what went', async () => {
    s3.deleteObject.mockResolvedValueOnce(denied);
    const { result } = setup();
    await act(() => result.current.remove(['a.txt', 'b.txt', 'img/']));
    expect(s3.deleteObject).toHaveBeenCalledWith({ accountId: 'a', bucket: 'assets', key: 'a.txt' });
    expect(s3.deleteObject).toHaveBeenCalledWith({ accountId: 'a', bucket: 'assets', key: 'b.txt' });
    expect(s3.deleteFolder).toHaveBeenCalledWith({ accountId: 'a', bucket: 'assets', prefix: 'img/' });
    expect(onKeysGone).toHaveBeenCalledWith(['b.txt', 'img/'], SCOPE);
    expect(onTreeChanged).toHaveBeenCalledWith('');
    expect(notify.error).toHaveBeenCalledWith('1 of 3 not deleted', 'AccessDenied: no');
  });

  it('toasts success when every delete worked', async () => {
    const { result } = setup();
    await act(() => result.current.remove(['a.txt']));
    expect(notify.success).toHaveBeenCalledWith('Deleted');
    expect(onKeysGone).toHaveBeenCalledWith(['a.txt'], SCOPE);
  });

  it('reports gone keys with the account and bucket the loop started in, after a switch mid-loop', async () => {
    let release!: (v: unknown) => void;
    s3.deleteObject.mockImplementationOnce(() => new Promise((r) => { release = r; }));
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result, rerender } = renderHook(
      ({ bucket }: { bucket: string }) => useFileOps('a', bucket, { onKeysGone, onTreeChanged }),
      { wrapper, initialProps: { bucket: 'assets' } },
    );
    let running!: Promise<void>;
    act(() => { running = result.current.remove(['a.txt', 'b.txt']); });
    rerender({ bucket: 'other' });
    await act(async () => { release(ok); await running; });
    expect(s3.deleteObject).toHaveBeenCalledWith({ accountId: 'a', bucket: 'assets', key: 'b.txt' });
    expect(onKeysGone).toHaveBeenCalledWith(['a.txt', 'b.txt'], { accountId: 'a', bucket: 'assets' });
  });

  it('does nothing without an account or bucket', async () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useFileOps('a', null, { onKeysGone, onTreeChanged }), { wrapper });
    await act(() => result.current.move(['a.txt'], 'x/'));
    await act(() => result.current.remove(['a.txt']));
    expect(s3.moveObject).not.toHaveBeenCalled();
    expect(s3.deleteObject).not.toHaveBeenCalled();
  });
});
