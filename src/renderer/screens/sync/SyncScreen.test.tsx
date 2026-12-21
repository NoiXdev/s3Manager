import { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProviders } from '../../AppProviders';
import { SyncScreen } from './SyncScreen';

vi.mock('../../lib/notify', () => ({
  notify: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), fromError: vi.fn() },
}));
import { notify } from '../../lib/notify';

Element.prototype.scrollIntoView ??= () => undefined;
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => undefined;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

type Deferred<T> = { promise: Promise<T>; resolve: (v: T) => void };
function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

const PLAN = {
  toCopy: 3,
  upToDate: 1,
  bytesToCopy: 4096,
  sample: [{ relKey: 'a b/ü+1.txt', size: 4096, reason: 'missing' }],
};

let s3: Record<string, ReturnType<typeof vi.fn>>;
let syncProgress: (p: Record<string, unknown>) => void;

beforeEach(() => {
  vi.clearAllMocks();
  s3 = {
    accounts: { list: vi.fn().mockResolvedValue({ ok: true, data: [
      { id: 'a1', label: 'AWS', provider: 'amazon-s3', region: 'eu-central-1' },
      { id: 'a2', label: 'Hetzner', provider: 'hetzner', region: 'fsn1' },
    ] }) } as unknown as ReturnType<typeof vi.fn>,
    listBuckets: vi.fn().mockResolvedValue({ ok: true, data: ['src', 'dst'] }),
    planSync: vi.fn().mockResolvedValue({ ok: true, data: PLAN }),
    runSync: vi.fn(() => new Promise(() => {})),
    localSyncPlan: vi.fn().mockResolvedValue({ ok: true, data: PLAN }),
    localSyncRun: vi.fn(() => new Promise(() => {})),
    selectSyncDirectory: vi.fn().mockResolvedValue({ ok: true, data: '/home/me/photos' }),
    cancelSync: vi.fn().mockResolvedValue({ ok: true, data: { cancelled: true } }),
    transferCancel: vi.fn(),
    onSyncProgress: vi.fn((cb) => { syncProgress = cb; return () => {}; }),
    onUploadProgress: vi.fn(() => () => {}),
    onDownloadProgress: vi.fn(() => () => {}),
  };
  (window as unknown as { s3: unknown }).s3 = s3;
});

/** The screen can be hidden and shown again, like leaving the Sync section. */
function Harness({ accountId = 'a1', bucket = 'src' }: { accountId?: string | null; bucket?: string | null }) {
  const [shown, setShown] = useState(true);
  return (
    <>
      <button onClick={() => setShown((s) => !s)}>toggle</button>
      {shown && <SyncScreen accountId={accountId} bucket={bucket} />}
    </>
  );
}

function renderScreen(props: { accountId?: string | null; bucket?: string | null } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AppProviders>
        <Harness {...props} />
      </AppProviders>
    </QueryClientProvider>,
  );
}

async function pick(triggerLabel: string, optionName: string) {
  await userEvent.click(await screen.findByRole('combobox', { name: triggerLabel }));
  await userEvent.click(await screen.findByRole('option', { name: optionName }));
}

async function pickDestination() {
  await pick('Destination account', 'Hetzner');
  await pick('Destination bucket', 'dst');
}

const button = (name: string) => screen.getByRole('button', { name });

describe('SyncScreen bucket tab', () => {
  it('takes the selected account and bucket as the source and previews a plan with a sample', async () => {
    renderScreen();
    await pickDestination();
    await userEvent.click(button('Preview'));
    expect(s3.planSync).toHaveBeenCalledWith({
      source: { accountId: 'a1', bucket: 'src', prefix: '' },
      dest: { accountId: 'a2', bucket: 'dst', prefix: '' },
    });
    expect(await screen.findByText('3 to copy · 1 up-to-date · 4.0 KB to transfer')).toBeInTheDocument();
    expect(screen.getByText('a b/ü+1.txt')).toBeInTheDocument();
  });

  it('refuses identical endpoints and an overlapping destination prefix', async () => {
    renderScreen();
    await pick('Destination account', 'AWS');
    await pick('Destination bucket', 'src');
    expect(await screen.findByText('Source and destination are the same.')).toBeInTheDocument();
    expect(button('Preview')).toBeDisabled();
    await userEvent.type(screen.getByRole('textbox', { name: 'Destination prefix' }), 'x/');
    expect(await screen.findByText('Destination overlaps the source prefix in the same bucket.')).toBeInTheDocument();
    expect(button('Preview')).toBeDisabled();
  });

  it('runs the previewed sync, shows the progress from the task store and routes cancel to cancelSync', async () => {
    renderScreen();
    await pickDestination();
    await userEvent.click(button('Preview'));
    await screen.findByText('3 to copy · 1 up-to-date · 4.0 KB to transfer');
    await userEvent.click(button('Run sync'));
    await userEvent.click(button('Run sync')).catch(() => undefined);
    expect(s3.runSync).toHaveBeenCalledTimes(1);
    const call = s3.runSync.mock.calls[0][0];
    expect(call).toMatchObject({
      source: { accountId: 'a1', bucket: 'src', prefix: '' },
      dest: { accountId: 'a2', bucket: 'dst', prefix: '' },
    });
    expect(await screen.findByText('Listing…')).toBeInTheDocument();
    act(() => syncProgress({ runId: call.runId, phase: 'copying', copied: 2, total: 5, bytesCopied: 1024, bytesTotal: 4096, failed: 0, currentKey: 'photos/a.jpg' }));
    expect(await screen.findByText('photos/a.jpg')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
    await userEvent.click(button('Cancel'));
    expect(s3.cancelSync).toHaveBeenCalledWith({ runId: call.runId });
    expect(s3.transferCancel).not.toHaveBeenCalled();
  });

  it('refuses tab switches during a run and still shows the progress after leaving and coming back', async () => {
    renderScreen();
    await pickDestination();
    await userEvent.click(button('Preview'));
    await screen.findByText('3 to copy · 1 up-to-date · 4.0 KB to transfer');
    await userEvent.click(button('Run sync'));
    const runId = s3.runSync.mock.calls[0][0].runId;
    await userEvent.click(screen.getByRole('tab', { name: 'Local ↔ Bucket' }));
    expect(screen.getByRole('tab', { name: 'Bucket → Bucket' })).toHaveAttribute('aria-selected', 'true');

    await userEvent.click(button('toggle')); // leave the Sync section
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    act(() => syncProgress({ runId, phase: 'copying', copied: 1, total: 4, bytesCopied: 10, bytesTotal: 40, failed: 0, currentKey: 'while/away.txt' }));
    await userEvent.click(button('toggle')); // and come back
    expect(await screen.findByText('while/away.txt')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
    expect(button('Cancel')).toBeInTheDocument();
  });

  it('shows the result with its failed objects and clears it when an endpoint changes', async () => {
    renderScreen();
    await pickDestination();
    const run = deferred<unknown>();
    s3.runSync.mockReturnValueOnce(run.promise);
    await userEvent.click(button('Preview'));
    await screen.findByText('3 to copy · 1 up-to-date · 4.0 KB to transfer');
    await userEvent.click(button('Run sync'));
    await act(async () => {
      run.resolve({ ok: true, data: { copied: 2, bytesCopied: 2048, canceled: false, failed: [{ key: 'bad/x.bin', code: 'AccessDenied', message: 'no' }] } });
    });
    expect(await screen.findByText(/Copied 2 object\(s\), 2.0 KB/)).toBeInTheDocument();
    expect(screen.getByText('bad/x.bin')).toBeInTheDocument();
    expect(screen.getByText('AccessDenied: no')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: 'Source prefix' }), 'p');
    expect(screen.queryByText('bad/x.bin')).not.toBeInTheDocument();
  });

  it('drops a plan that lands after an endpoint changed', async () => {
    renderScreen();
    await pickDestination();
    const plan = deferred<unknown>();
    s3.planSync.mockReturnValueOnce(plan.promise);
    await userEvent.click(button('Preview'));
    expect(await screen.findByText('Computing plan…')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: 'Source prefix' }), 'z');
    await act(async () => { plan.resolve({ ok: true, data: PLAN }); });
    expect(screen.queryByText('Computing plan…')).not.toBeInTheDocument();
    expect(screen.queryByText(/to copy/)).not.toBeInTheDocument();
    expect(button('Run sync')).toBeDisabled();
  });

  it('toasts a failed preview and offers no Run', async () => {
    renderScreen();
    await pickDestination();
    s3.planSync.mockResolvedValueOnce({ ok: false, error: { code: 'AccessDenied', message: 'no' } });
    await userEvent.click(button('Preview'));
    await waitFor(() => expect(notify.fromError).toHaveBeenCalledTimes(1));
    expect(notify.fromError).toHaveBeenCalledWith('Preview failed', expect.objectContaining({ message: expect.stringContaining('no') }));
    expect(button('Run sync')).toBeDisabled();
  });

  it('shows a loading line, then an error line, instead of the form while accounts are not loaded', async () => {
    const list = deferred<unknown>();
    (s3.accounts as unknown as { list: ReturnType<typeof vi.fn> }).list.mockReturnValue(list.promise);
    renderScreen();
    expect(await screen.findByText('Loading…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Preview' })).not.toBeInTheDocument();
    await act(async () => { list.resolve({ ok: false, error: { code: 'Boom', message: 'cannot read' } }); });
    expect(await screen.findByRole('alert')).toHaveTextContent('cannot read');
    expect(screen.queryByRole('button', { name: 'Preview' })).not.toBeInTheDocument();
  });
});

describe('SyncScreen local tab', () => {
  it('chooses a folder, previews and runs an upload with the local args', async () => {
    renderScreen();
    await userEvent.click(await screen.findByRole('tab', { name: 'Local ↔ Bucket' }));
    expect(screen.getByText('No folder chosen')).toBeInTheDocument();
    expect(button('Preview')).toBeDisabled();
    await userEvent.click(button('Choose folder…'));
    expect(await screen.findByText('/home/me/photos')).toBeInTheDocument();
    await userEvent.click(button('Preview'));
    const args = { direction: 'upload', localPath: '/home/me/photos', remote: { accountId: 'a1', bucket: 'src', prefix: '' } };
    expect(s3.localSyncPlan).toHaveBeenCalledWith(args);
    await screen.findByText('3 to copy · 1 up-to-date · 4.0 KB to transfer');
    await userEvent.click(button('Run sync'));
    expect(s3.runSync).not.toHaveBeenCalled();
    expect(s3.localSyncRun).toHaveBeenCalledWith(expect.objectContaining({ ...args, runId: expect.any(String) }));
  });

  it('switches the direction to download', async () => {
    renderScreen();
    await userEvent.click(await screen.findByRole('tab', { name: 'Local ↔ Bucket' }));
    await userEvent.click(button('Choose folder…'));
    await screen.findByText('/home/me/photos');
    await userEvent.click(screen.getByRole('radio', { name: 'Download (bucket → local)' }));
    await userEvent.click(button('Preview'));
    expect(s3.localSyncPlan).toHaveBeenCalledWith(expect.objectContaining({ direction: 'download' }));
  });

  it('keeps the previous folder when the dialog is dismissed', async () => {
    renderScreen();
    await userEvent.click(await screen.findByRole('tab', { name: 'Local ↔ Bucket' }));
    s3.selectSyncDirectory.mockResolvedValueOnce({ ok: true, data: null });
    await userEvent.click(button('Choose folder…'));
    await waitFor(() => expect(s3.selectSyncDirectory).toHaveBeenCalled());
    expect(screen.getByText('No folder chosen')).toBeInTheDocument();
  });
});
