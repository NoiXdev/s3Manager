import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from '../../i18n';

vi.mock('../../lib/notify', () => ({
  notify: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), fromError: vi.fn() },
}));
import { notify } from '../../lib/notify';
import { StartupUpdateCheck } from './StartupUpdateCheck';

const update = { currentVersion: '1.0.0', latestVersion: '2.0.0', updateAvailable: true, releaseUrl: 'https://example/r', installer: null };

function stub(settings: object, check: unknown = vi.fn().mockResolvedValue({ ok: true, data: update })) {
  (window as unknown as { s3: unknown }).s3 = {
    getSettings: vi.fn().mockResolvedValue({ ok: true, data: settings }),
    setSettings: vi.fn().mockResolvedValue({ ok: true, data: {} }),
    checkForUpdate: check,
  };
}

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <StartupUpdateCheck />
    </QueryClientProvider>,
  );
}

beforeEach(() => vi.clearAllMocks());

describe('StartupUpdateCheck', () => {
  it('toasts once when a due check finds an update', async () => {
    stub({ autoCheckUpdates: true, lastUpdateCheckAt: null });
    const { rerender } = mount();
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith(i18n.t('updates.available', { version: '2.0.0' })));
    rerender(<></>);
    expect(notify.success).toHaveBeenCalledTimes(1);
    expect((window as unknown as { s3: { checkForUpdate: unknown } }).s3.checkForUpdate).toHaveBeenCalledTimes(1);
  });

  it('does not check when auto-check is off or the last check was recent', async () => {
    stub({ autoCheckUpdates: false, lastUpdateCheckAt: null });
    mount();
    await waitFor(() => expect((window as unknown as { s3: { getSettings: unknown } }).s3.getSettings).toHaveBeenCalled());
    stub({ autoCheckUpdates: true, lastUpdateCheckAt: Date.now() });
    mount();
    await waitFor(() => expect((window as unknown as { s3: { getSettings: unknown } }).s3.getSettings).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect((window as unknown as { s3: { checkForUpdate: unknown } }).s3.checkForUpdate).toHaveBeenCalledTimes(0);
    expect(notify.success).not.toHaveBeenCalled();
  });

  it('stays silent when the check finds nothing or fails', async () => {
    stub({ autoCheckUpdates: true, lastUpdateCheckAt: null }, vi.fn().mockResolvedValue({ ok: true, data: { ...update, updateAvailable: false } }));
    mount();
    await waitFor(() => expect((window as unknown as { s3: { checkForUpdate: unknown } }).s3.checkForUpdate).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(notify.success).not.toHaveBeenCalled();
    expect(notify.error).not.toHaveBeenCalled();
  });
});
