import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useBucketTree } from './useBucketTree';

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

const listObjects = vi.fn();

beforeEach(() => {
  listObjects.mockReset();
  listObjects.mockResolvedValue({
    ok: true,
    data: { folders: [{ name: 'img/', prefix: 'img/' }], files: [], nextToken: null },
  });
  (window as unknown as { s3: unknown }).s3 = {
    listBuckets: vi.fn(async (accountId: string) => ({
      ok: true,
      data: accountId === 'a' ? ['assets', 'logs'] : ['other'],
    })),
    listObjects,
  };
});

describe('useBucketTree', () => {
  it('has no rows without an account', () => {
    const { result } = renderHook(() => useBucketTree(null), { wrapper: wrapper() });
    expect(result.current.rows).toEqual([]);
  });

  it('lists the buckets as unloaded top rows', async () => {
    const { result } = renderHook(() => useBucketTree('a'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.rows).toHaveLength(2));
    expect(result.current.rows).toEqual([
      { key: 'assets', parentKey: null, label: 'assets', unloaded: true },
      { key: 'logs', parentKey: null, label: 'logs', unloaded: true },
    ]);
    expect(listObjects).not.toHaveBeenCalled();
  });

  it('loads the folders of a bucket once and adds them as child rows', async () => {
    const { result } = renderHook(() => useBucketTree('a'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.rows).toHaveLength(2));
    act(() => result.current.loadChildren('assets'));
    await waitFor(() => expect(result.current.rows).toHaveLength(3));
    expect(listObjects).toHaveBeenCalledTimes(1);
    expect(listObjects).toHaveBeenCalledWith(expect.objectContaining({ accountId: 'a', bucket: 'assets', prefix: '' }));
    expect(result.current.rows[0]).toEqual({ key: 'assets', parentKey: null, label: 'assets', unloaded: false });
    expect(result.current.rows[1]).toEqual({ key: 'assets/img/', parentKey: 'assets', label: 'img', unloaded: true });
    act(() => result.current.loadChildren('assets'));
    await new Promise((r) => setTimeout(r, 20));
    expect(listObjects).toHaveBeenCalledTimes(1);
  });

  it('loads two levels requested in the same tick', async () => {
    const { result } = renderHook(() => useBucketTree('a'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.rows).toHaveLength(2));
    act(() => {
      result.current.loadChildren('assets');
      result.current.loadChildren('logs');
    });
    await waitFor(() => expect(result.current.rows).toHaveLength(4));
    expect(listObjects).toHaveBeenCalledTimes(2);
  });

  it('lists a level again after switching away from the account and back', async () => {
    const { result, rerender } = renderHook(({ id }) => useBucketTree(id), {
      wrapper: wrapper(),
      initialProps: { id: 'a' as string | null },
    });
    await waitFor(() => expect(result.current.rows).toHaveLength(2));
    act(() => result.current.loadChildren('assets'));
    await waitFor(() => expect(result.current.rows).toHaveLength(3));
    rerender({ id: 'b' });
    await waitFor(() => expect(result.current.rows).toHaveLength(1));
    rerender({ id: 'a' });
    await waitFor(() => expect(result.current.rows).toHaveLength(2));
    act(() => result.current.loadChildren('assets'));
    await waitFor(() => expect(listObjects).toHaveBeenCalledTimes(2));
  });

  it('loads nested folders with the folder prefix', async () => {
    const { result } = renderHook(() => useBucketTree('a'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.rows).toHaveLength(2));
    act(() => result.current.loadChildren('assets'));
    await waitFor(() => expect(result.current.rows).toHaveLength(3));
    listObjects.mockResolvedValueOnce({
      ok: true,
      data: { folders: [{ name: 'img/2024/', prefix: 'img/2024/' }], files: [], nextToken: null },
    });
    act(() => result.current.loadChildren('assets/img/'));
    await waitFor(() => expect(result.current.rows).toHaveLength(4));
    expect(listObjects).toHaveBeenLastCalledWith(expect.objectContaining({ bucket: 'assets', prefix: 'img/' }));
    expect(result.current.rows[2]).toEqual({ key: 'assets/img/2024/', parentKey: 'assets/img/', label: '2024', unloaded: true });
  });

  it('marks a folder whose listing failed and retries on the next load request', async () => {
    const { result } = renderHook(() => useBucketTree('a'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.rows).toHaveLength(2));
    listObjects.mockResolvedValueOnce({ ok: false, error: { code: 'AccessDenied', message: 'no' } });
    act(() => result.current.loadChildren('logs'));
    await waitFor(() => expect(result.current.rows[1].loadError).toBeTruthy());
    act(() => result.current.loadChildren('logs'));
    await waitFor(() => expect(result.current.rows[1].unloaded).toBe(false));
    expect(listObjects).toHaveBeenCalledTimes(2);
  });

  it('re-lists one level on refresh', async () => {
    const { result } = renderHook(() => useBucketTree('a'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.rows).toHaveLength(2));
    act(() => result.current.loadChildren('assets'));
    await waitFor(() => expect(result.current.rows).toHaveLength(3));
    listObjects.mockResolvedValueOnce({
      ok: true,
      data: { folders: [{ name: 'img/', prefix: 'img/' }, { name: 'docs/', prefix: 'docs/' }], files: [], nextToken: null },
    });
    act(() => result.current.refresh('assets', ''));
    await waitFor(() => expect(result.current.rows).toHaveLength(4));
    expect(listObjects).toHaveBeenCalledTimes(2);
  });

  it('drops the loaded children when the account changes', async () => {
    const { result, rerender } = renderHook(({ id }) => useBucketTree(id), {
      wrapper: wrapper(),
      initialProps: { id: 'a' as string | null },
    });
    await waitFor(() => expect(result.current.rows).toHaveLength(2));
    act(() => result.current.loadChildren('assets'));
    await waitFor(() => expect(result.current.rows).toHaveLength(3));
    rerender({ id: 'b' });
    await waitFor(() => expect(result.current.rows).toEqual([{ key: 'other', parentKey: null, label: 'other', unloaded: true }]));
    rerender({ id: 'a' });
    await waitFor(() => expect(result.current.rows).toHaveLength(2));
    expect(result.current.rows.every((r) => r.unloaded)).toBe(true);
  });
});
