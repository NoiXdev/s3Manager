import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('../appearance', async (orig) => ({ ...(await orig<typeof import('../appearance')>()), applyMode: vi.fn() }));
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
  it('reverts the applied mode and reports a failed write', async () => {
    stub('dark');
    const s3 = (window as unknown as { s3: { setSettings: ReturnType<typeof vi.fn> } }).s3;
    s3.setSettings.mockResolvedValue({ ok: false, error: { code: 'IO', message: 'disk full' } });
    const { result } = renderHook(() => useAppearance(), { wrapper });
    await waitFor(() => expect(result.current.mode).toBe('dark'));
    const onError = vi.fn();
    const onSuccess = vi.fn();
    act(() => result.current.setMode('light', { onError, onSuccess }));
    expect(applyMode).toHaveBeenLastCalledWith('light');
    await waitFor(() => expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: 'IO: disk full' })));
    expect(applyMode).toHaveBeenLastCalledWith('dark');
    expect(result.current.mode).toBe('dark');
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('reports a saved mode', async () => {
    stub('dark');
    const { result } = renderHook(() => useAppearance(), { wrapper });
    await waitFor(() => expect(result.current.mode).toBe('dark'));
    const onSuccess = vi.fn();
    act(() => result.current.setMode('light', { onSuccess }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
  });
});
