import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { SyncProgress } from '../../../main/s3/sync';
import { ToastProvider } from '../ui/ToastProvider';
import { SyncRunProvider, useSyncRun } from './SyncRunProvider';

const ARGS = { source: { accountId: 's', bucket: 'src', prefix: '' }, dest: { accountId: 'd', bucket: 'dst', prefix: '' } };
const LARGS = { direction: 'upload' as const, localPath: '/data', remote: { accountId: 'a', bucket: 'b', prefix: '' } };
const RESULT = { copied: 3, bytesCopied: 30, failed: [], canceled: false };

function Harness() {
  const sr = useSyncRun();
  return (
    <div>
      <span data-testid="running">{String(sr.running)}</span>
      <span data-testid="phase">{sr.progress?.phase ?? 'none'}</span>
      <span data-testid="copied">{sr.result?.copied ?? -1}</span>
      <button onClick={() => void sr.runBucket(ARGS).catch(() => {})}>runBucket</button>
      <button onClick={() => void sr.runLocal(LARGS).catch(() => {})}>runLocal</button>
      <button onClick={sr.cancel}>cancel</button>
      <button onClick={sr.clearResult}>clearResult</button>
    </div>
  );
}

function renderHarness() {
  return render(
    <ToastProvider>
      <SyncRunProvider><Harness /></SyncRunProvider>
    </ToastProvider>,
  );
}

let progressCb: ((p: SyncProgress) => void) | undefined;
beforeEach(() => {
  progressCb = undefined;
  (window as unknown as { s3: unknown }).s3 = {
    onSyncProgress: vi.fn((cb: (p: SyncProgress) => void) => { progressCb = cb; return () => {}; }),
    runSync: vi.fn().mockResolvedValue({ ok: true, data: RESULT }),
    localSyncRun: vi.fn().mockResolvedValue({ ok: true, data: { ...RESULT, copied: 2 } }),
    cancelSync: vi.fn().mockResolvedValue({ ok: true, data: true }),
  };
});

describe('SyncRunProvider', () => {
  it('runBucket stores the result, ends not-running, and toasts success', async () => {
    renderHarness();
    await userEvent.click(screen.getByRole('button', { name: 'runBucket' }));
    expect(window.s3.runSync).toHaveBeenCalledWith({ ...ARGS, runId: expect.any(String) });
    expect(screen.getByTestId('running')).toHaveTextContent('false');
    expect(screen.getByTestId('copied')).toHaveTextContent('3');
    expect(await screen.findByText('Synced 3 object(s)')).toBeInTheDocument();
  });

  it('runLocal calls window.s3.localSyncRun', async () => {
    renderHarness();
    await userEvent.click(screen.getByRole('button', { name: 'runLocal' }));
    expect(window.s3.localSyncRun).toHaveBeenCalledWith({ ...LARGS, runId: expect.any(String) });
  });

  it('toasts an error when the run fails', async () => {
    (window.s3.runSync as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: false, error: { code: 'AccessDenied', message: 'nope' } });
    renderHarness();
    await userEvent.click(screen.getByRole('button', { name: 'runBucket' }));
    expect(await screen.findByText('AccessDenied: nope')).toBeInTheDocument();
    expect(screen.getByTestId('running')).toHaveTextContent('false');
  });

  it('updates progress for the current run and ignores a foreign runId', async () => {
    let finish!: (v: unknown) => void;
    (window.s3.runSync as ReturnType<typeof vi.fn>).mockReturnValue(new Promise((r) => { finish = r; }));
    renderHarness();
    await userEvent.click(screen.getByRole('button', { name: 'runBucket' }));
    const { runId } = (window.s3.runSync as ReturnType<typeof vi.fn>).mock.calls[0][0] as { runId: string };
    const ev = { phase: 'copying' as const, copied: 4, total: 9, bytesCopied: 0, bytesTotal: 0, failed: 0 };
    act(() => progressCb!({ ...ev, runId: 'someone-else' }));
    expect(screen.getByTestId('phase')).toHaveTextContent('listing');
    act(() => progressCb!({ ...ev, runId }));
    expect(screen.getByTestId('phase')).toHaveTextContent('copying');
    await act(async () => { finish({ ok: true, data: RESULT }); });
  });

  it('does not show a superseded run as the current result', async () => {
    let finish1!: (v: unknown) => void;
    const mock = window.s3.runSync as ReturnType<typeof vi.fn>;
    mock.mockReturnValueOnce(new Promise((r) => { finish1 = r; }));
    mock.mockResolvedValueOnce({ ok: true, data: { ...RESULT, copied: 7 } });
    renderHarness();
    await userEvent.click(screen.getByRole('button', { name: 'runBucket' }));
    await userEvent.click(screen.getByRole('button', { name: 'runBucket' }));
    expect(screen.getByTestId('copied')).toHaveTextContent('7');
    await act(async () => { finish1({ ok: true, data: { ...RESULT, copied: 0, canceled: true } }); });
    expect(screen.getByTestId('copied')).toHaveTextContent('7');
    expect(screen.getByTestId('running')).toHaveTextContent('false');
  });

  it('cancel sends the id of the run it started', async () => {
    let finish!: (v: unknown) => void;
    (window.s3.runSync as ReturnType<typeof vi.fn>).mockReturnValue(new Promise((r) => { finish = r; }));
    renderHarness();
    await userEvent.click(screen.getByRole('button', { name: 'runBucket' }));
    const { runId } = (window.s3.runSync as ReturnType<typeof vi.fn>).mock.calls[0][0] as { runId: string };
    await userEvent.click(screen.getByRole('button', { name: 'cancel' }));
    expect(window.s3.cancelSync).toHaveBeenCalledWith({ runId });
    await act(async () => { finish({ ok: true, data: RESULT }); });
  });

  it('cancel without a run does not call cancelSync', async () => {
    renderHarness();
    await userEvent.click(screen.getByRole('button', { name: 'cancel' }));
    expect(window.s3.cancelSync).not.toHaveBeenCalled();
  });
});
