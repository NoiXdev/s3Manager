import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { TableSort } from '@noix-dev/brix-core';
import { notify } from '../../lib/notify';
import { useListing } from './useListing';

vi.mock('../../lib/notify', () => ({
  notify: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), fromError: vi.fn() },
}));

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function file(name: string, size: number, lastModified: string | null = null) {
  return { name, key: name, size, lastModified, storageClass: null, etag: null };
}

const page = (files: ReturnType<typeof file>[], nextToken: string | null, folders: { name: string; prefix: string }[] = []) => ({
  ok: true,
  data: { folders, files, nextToken },
});

const pages = {
  first: page([file('a', 10), file('b', 50)], 't1', [{ name: 'dir/', prefix: 'dir/' }]),
  second: page([file('c', 30), file('d', 60)], 't2'),
  third: page([file('e', 20), file('f', 40)], null),
};

let listObjects: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  listObjects = vi.fn(async ({ continuationToken }: { continuationToken?: string }) => {
    if (continuationToken === undefined) return pages.first;
    return continuationToken === 't1' ? pages.second : pages.third;
  });
  (window as unknown as { s3: unknown }).s3 = { listObjects };
});

const names = (entries: { name: string }[]) => entries.map((e) => e.name);

describe('useListing', () => {
  it('maps folders first, then objects, and loads the next page on loadMore', async () => {
    const { result } = renderHook(() => useListing('a', 'b', '', null), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.state).toBe('ready'));
    expect(result.current.entries[0]).toEqual({ key: 'dir/', name: 'dir/', kind: 'folder', size: null, lastModified: null });
    expect(result.current.entries[1]).toEqual({ key: 'a', name: 'a', kind: 'object', size: 10, lastModified: null, storageClass: undefined });
    expect(names(result.current.entries)).toEqual(['dir/', 'a', 'b']);
    expect(result.current.hasMore).toBe(true);
    act(() => result.current.loadMore());
    await waitFor(() => expect(names(result.current.entries)).toEqual(['dir/', 'a', 'b', 'c', 'd']));
    expect(result.current.hasMore).toBe(true);
  });

  it('loads every page for a size sort, sorts all rows and keeps them when going back to server order', async () => {
    let sort: TableSort = { column: 'size', direction: 'desc' };
    const { result, rerender } = renderHook(() => useListing('a', 'b', '', sort), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.entries).toHaveLength(7));
    expect(listObjects).toHaveBeenCalledTimes(3);
    expect(result.current.hasMore).toBe(false);
    expect(result.current.loadingMore).toBe(false);
    expect(names(result.current.entries)).toEqual(['dir/', 'd', 'b', 'f', 'c', 'e', 'a']);
    sort = null;
    rerender();
    expect(names(result.current.entries)).toEqual(['dir/', 'a', 'b', 'c', 'd', 'e', 'f']);
    expect(listObjects).toHaveBeenCalledTimes(3);
  });

  it('reports loadingMore while a sort loads the remaining pages', async () => {
    let release: (() => void) | undefined;
    listObjects.mockImplementation(async ({ continuationToken }: { continuationToken?: string }) => {
      if (continuationToken === undefined) return pages.first;
      if (continuationToken === 't1') await new Promise<void>((resolve) => (release = resolve));
      return continuationToken === 't1' ? pages.second : pages.third;
    });
    const sort: TableSort = { column: 'size', direction: 'asc' };
    const { result } = renderHook(() => useListing('a', 'b', '', sort), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.state).toBe('ready'));
    await waitFor(() => expect(result.current.loadingMore).toBe(true));
    act(() => release?.());
    await waitFor(() => expect(result.current.loadingMore).toBe(false));
    expect(result.current.entries).toHaveLength(7);
  });

  it('reverses the loaded list for name descending', async () => {
    const sort: TableSort = { column: 'name', direction: 'desc' };
    const { result } = renderHook(() => useListing('a', 'b', '', sort), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.entries).toHaveLength(7));
    expect(result.current.hasMore).toBe(false);
    expect(listObjects).toHaveBeenCalledTimes(3);
    expect(names(result.current.entries)).toEqual(['dir/', 'f', 'e', 'd', 'c', 'b', 'a']);
  });

  it('keeps the loaded rows, stops asking for more and toasts once when a later page fails; refresh starts over', async () => {
    listObjects.mockImplementation(async ({ continuationToken }: { continuationToken?: string }) => {
      if (continuationToken === undefined) return pages.first;
      return { ok: false, error: { code: 'Network', message: 'down' } };
    });
    const { result } = renderHook(() => useListing('a', 'b', '', null), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.state).toBe('ready'));
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.hasMore).toBe(false));
    expect(result.current.state).toBe('ready');
    expect(names(result.current.entries)).toEqual(['dir/', 'a', 'b']);
    expect(notify.fromError).toHaveBeenCalledTimes(1);
    expect(notify.fromError).toHaveBeenCalledWith(expect.any(String), { code: 'Network', message: 'down' });
    act(() => result.current.loadMore());
    expect(listObjects).toHaveBeenCalledTimes(2);

    listObjects.mockClear();
    act(() => result.current.refresh());
    await waitFor(() => expect(listObjects).toHaveBeenCalledWith(expect.objectContaining({ continuationToken: undefined })));
    await waitFor(() => expect(result.current.hasMore).toBe(true));
    expect(notify.fromError).toHaveBeenCalledTimes(1);
  });

  it('does not retry a failing page forever while a sort loads everything', async () => {
    listObjects.mockImplementation(async ({ continuationToken }: { continuationToken?: string }) => {
      if (continuationToken === undefined) return pages.first;
      return { ok: false, error: { code: 'Network', message: 'down' } };
    });
    const sort: TableSort = { column: 'size', direction: 'asc' };
    const { result } = renderHook(() => useListing('a', 'b', '', sort), { wrapper: wrapper() });
    await waitFor(() => expect(notify.fromError).toHaveBeenCalledTimes(1));
    expect(result.current.loadingMore).toBe(false);
    expect(listObjects).toHaveBeenCalledTimes(2);
  });

  it('keeps entries without a date last when sorting by last modified, in both directions', async () => {
    const dated = (name: string, lastModified: string | null) => file(name, 1, lastModified);
    listObjects.mockResolvedValue(
      page([dated('old', '2024-01-01T00:00:00Z'), dated('none', null), dated('new', '2025-01-01T00:00:00Z')], null),
    );
    let sort: TableSort = { column: 'lastModified', direction: 'asc' };
    const { result, rerender } = renderHook(() => useListing('a', 'b', '', sort), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.state).toBe('ready'));
    expect(names(result.current.entries)).toEqual(['old', 'new', 'none']);
    sort = { column: 'lastModified', direction: 'desc' };
    rerender();
    expect(names(result.current.entries)).toEqual(['new', 'old', 'none']);
  });

  it('is empty for an empty prefix', async () => {
    listObjects.mockResolvedValue(page([], null));
    const { result } = renderHook(() => useListing('a', 'b', '', null), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.state).toBe('empty'));
  });

  it('is error when the first page fails', async () => {
    listObjects.mockResolvedValue({ ok: false, error: { code: 'AccessDenied', message: 'no' } });
    const { result } = renderHook(() => useListing('a', 'b', '', null), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.state).toBe('error'));
  });

  it('has nothing to show and calls nothing without a bucket', () => {
    const { result } = renderHook(() => useListing('a', null, '', null), { wrapper: wrapper() });
    expect(result.current.state).toBe('ready');
    expect(result.current.entries).toEqual([]);
    expect(listObjects).not.toHaveBeenCalled();
  });
});
