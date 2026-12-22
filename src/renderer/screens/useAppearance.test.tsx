import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('../appearance', async (orig) => ({ ...(await orig<typeof import('../appearance')>()), applyMode: vi.fn() }));
vi.mock('../lib/notify', () => ({ notify: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), fromError: vi.fn() } }));
import { notify } from '../lib/notify';
import { APPEARANCE_KEY, applyMode } from '../appearance';
import { useAppearance } from './useAppearance';

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

function stub(theme: string) {
  (window as unknown as { s3: unknown }).s3 = {
    getSettings: vi.fn().mockResolvedValue({ ok: true, data: { theme } }),
    setSettings: vi.fn().mockResolvedValue({ ok: true, data: { theme: 'light' } }),
    getAppInfo: vi.fn().mockResolvedValue({ ok: true, data: {} }),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});

describe('useAppearance', () => {
  it('applies the mode stored in settings', async () => {
    stub('dark');
    const { result } = renderHook(() => useAppearance(), { wrapper });
    await waitFor(() => expect(applyMode).toHaveBeenCalledWith('dark'));
    expect(result.current.mode).toBe('dark');
  });

  it('setMode applies the mode and writes it to settings', async () => {
    stub('dark');
    const { result } = renderHook(() => useAppearance(), { wrapper });
    await waitFor(() => expect(result.current.mode).toBe('dark'));
    act(() => result.current.setMode('light'));
    expect(applyMode).toHaveBeenCalledWith('light');
    await waitFor(() =>
      expect((window as unknown as { s3: { setSettings: unknown } }).s3.setSettings).toHaveBeenCalledWith({ theme: 'light' }),
    );
  });

  it('uses the mirrored mode while settings load, defaulting to system', async () => {
    stub('dark');
    window.localStorage.setItem(APPEARANCE_KEY, 'light');
    const { result } = renderHook(() => useAppearance(), { wrapper });
    expect(result.current.mode).toBe('light');
    expect(applyMode).not.toHaveBeenCalled();
    await waitFor(() => expect(result.current.mode).toBe('dark'));

    window.localStorage.clear();
    stub('dark');
    const second = renderHook(() => useAppearance(), { wrapper });
    expect(second.result.current.mode).toBe('system');
  });
  it('reverts to the stored mode and toasts a failed write, even after the owner unmounted', async () => {
    stub('dark');
    const s3 = (window as unknown as { s3: { setSettings: ReturnType<typeof vi.fn> } }).s3;
    let reject: (v: unknown) => void = () => {};
    s3.setSettings.mockReturnValue(new Promise((r) => (reject = r)));
    const { result, unmount } = renderHook(() => useAppearance(), { wrapper });
    await waitFor(() => expect(result.current.mode).toBe('dark'));
    act(() => result.current.setMode('light'));
    expect(applyMode).toHaveBeenLastCalledWith('light');
    unmount();
    reject({ ok: false, error: { code: 'IO', message: 'disk full' } });
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith('disk full'));
    expect(applyMode).toHaveBeenLastCalledWith('dark');
    expect(notify.success).not.toHaveBeenCalled();
  });

  it('restores the stored mode, not an intermediate one, when a change after a failed one also fails', async () => {
    stub('dark');
    const s3 = (window as unknown as { s3: { setSettings: ReturnType<typeof vi.fn> } }).s3;
    const rejects: ((v: unknown) => void)[] = [];
    s3.setSettings.mockImplementation(() => new Promise((r) => rejects.push(r)));
    const { result } = renderHook(() => useAppearance(), { wrapper });
    await waitFor(() => expect(result.current.mode).toBe('dark'));
    act(() => result.current.setMode('light'));
    act(() => result.current.setMode('system'));
    await waitFor(() => expect(rejects).toHaveLength(2));
    const fail = { ok: false, error: { code: 'IO', message: 'disk full' } };
    rejects[0](fail);
    await waitFor(() => expect(notify.error).toHaveBeenCalledTimes(1));
    rejects[1](fail);
    await waitFor(() => expect(notify.error).toHaveBeenCalledTimes(2));
    expect(applyMode).toHaveBeenLastCalledWith('dark');
  });

  it('confirms a saved mode', async () => {
    stub('dark');
    const { result } = renderHook(() => useAppearance(), { wrapper });
    await waitFor(() => expect(result.current.mode).toBe('dark'));
    act(() => result.current.setMode('light'));
    await waitFor(() => expect(notify.success).toHaveBeenCalled());
  });
});
