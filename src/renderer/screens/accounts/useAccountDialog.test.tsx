import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrixProviders } from '../../brix/BrixProviders';
import '../../views/accounts/testSupport';
import i18n from '../../i18n';
import { useAccountDialog } from './useAccountDialog';

vi.mock('../../lib/notify', () => ({
  notify: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), fromError: vi.fn() },
}));
import { notify } from '../../lib/notify';

const t = (key: string): string => i18n.t(key);
const created = { id: 'n', label: 'x', provider: 'amazon-s3', region: 'r', accessKeyId: 'AK', forcePathStyle: false, createdAt: 1 };

let create: ReturnType<typeof vi.fn>;
let resolveCreate: (v: unknown) => void;
const onSaved = vi.fn();

function Harness() {
  const { open, dialog } = useAccountDialog({ onSaved });
  return (
    <>
      <button onClick={() => open()}>open-dialog</button>
      {dialog}
    </>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  create = vi.fn(() => new Promise((r) => { resolveCreate = r; }));
  (window as unknown as { s3: unknown }).s3 = {
    accounts: { list: vi.fn().mockResolvedValue({ ok: true, data: [] }), create, test: vi.fn(), update: vi.fn() },
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <BrixProviders language="en">
        <Harness />
      </BrixProviders>
    </QueryClientProvider>,
  );
});

async function fillAndSave() {
  await userEvent.click(screen.getByRole('button', { name: 'open-dialog' }));
  const dialog = await screen.findByRole('dialog');
  await userEvent.type(within(dialog).getByRole('textbox', { name: t('accounts.label') }), 'x');
  await userEvent.type(within(dialog).getByRole('textbox', { name: t('accounts.accessKeyId') }), 'AK');
  await userEvent.type(within(dialog).getByLabelText(t('accounts.secretAccessKey')), 'sk');
  await userEvent.click(within(dialog).getByRole('button', { name: t('accounts.add') }));
  return dialog;
}

describe('useAccountDialog late saves', () => {
  it('does not report a save that lands after the dialog was closed, but toasts it', async () => {
    const dialog = await fillAndSave();
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    resolveCreate({ ok: true, data: created });
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith(t('accounts.saved')));
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('refuses a second create from a reopened dialog while the first save is in flight', async () => {
    const dialog = await fillAndSave();
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await fillAndSave();
    expect(create).toHaveBeenCalledTimes(1);
    resolveCreate({ ok: true, data: created });
    await waitFor(() => expect(notify.success).toHaveBeenCalled());
  });

  it('reports a save that lands while its dialog is still open', async () => {
    await fillAndSave();
    resolveCreate({ ok: true, data: created });
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(created));
    expect(notify.success).not.toHaveBeenCalled();
  });
});
