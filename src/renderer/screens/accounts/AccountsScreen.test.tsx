import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrixProviders } from '../../brix/BrixProviders';
import '../../views/accounts/testSupport';
import i18n from '../../i18n';
import { AccountsScreen } from './AccountsScreen';

vi.mock('../../lib/notify', () => ({
  notify: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), fromError: vi.fn() },
}));
import { notify } from '../../lib/notify';

const t = (key: string, opts: Record<string, unknown> = {}): string => i18n.t(key, opts);

type Deferred<T> = { promise: Promise<T>; resolve: (v: T) => void };
function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const aws = { id: 'a1', label: 'AWS prod', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'AKIAOLD', forcePathStyle: false, createdAt: 1 };
const minio = { id: 'a2', label: 'Local MinIO', provider: 'custom', endpoint: 'http://localhost:9000', region: 'us-east-1', accessKeyId: 'minio', forcePathStyle: true, createdAt: 2 };

type S3 = {
  accounts: Record<string, ReturnType<typeof vi.fn>>;
  saveTextFile: ReturnType<typeof vi.fn>;
  openTextFile: ReturnType<typeof vi.fn>;
};
let s3: S3;
let onAccountRemoved: ReturnType<typeof vi.fn<(id: string) => void>>;

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
  s3 = {
    accounts: {
      list: vi.fn().mockResolvedValue({ ok: true, data: [aws, minio] }),
      create: vi.fn().mockResolvedValue({ ok: true, data: { ...aws, id: 'n' } }),
      update: vi.fn().mockResolvedValue({ ok: true, data: aws }),
      test: vi.fn().mockResolvedValue({ ok: true, data: true }),
      remove: vi.fn().mockResolvedValue({ ok: true, data: true }),
      export: vi.fn().mockResolvedValue({ ok: true, data: 'EXPORT-BLOB' }),
      importPreview: vi.fn().mockResolvedValue({ ok: true, data: { encrypted: false, accounts: [{ label: 'Fresh', provider: 'hetzner' }, { label: 'AWS prod', provider: 'amazon-s3' }] } }),
      import: vi.fn().mockResolvedValue({ ok: true, data: [aws] }),
    },
    saveTextFile: vi.fn().mockResolvedValue({ ok: true, data: { saved: true } }),
    openTextFile: vi.fn().mockResolvedValue({ ok: true, data: 'plain:XYZ' }),
  };
  (window as unknown as { s3: unknown }).s3 = s3;
  onAccountRemoved = vi.fn<(id: string) => void>();
});

function renderScreen() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const utils = render(
    <QueryClientProvider client={client}>
      <BrixProviders language="en">
        <AccountsScreen onAccountRemoved={onAccountRemoved} />
      </BrixProviders>
    </QueryClientProvider>,
  );
  return { ...utils, client };
}

/** Everything the mutation cache still holds (variables and data of every mutation), as one string. */
function retained(client: QueryClient): string {
  return client
    .getMutationCache()
    .getAll()
    .map((m) => JSON.stringify([m.state.variables ?? null, m.state.data ?? null]))
    .join('\n');
}

const rowMenu = async (label: string, item: string) => {
  await userEvent.click(await screen.findByRole('button', { name: `Actions for ${label}` }));
  await userEvent.click(screen.getByRole('menuitem', { name: item }));
};

describe('AccountsScreen list', () => {
  it('lists the stored accounts', async () => {
    renderScreen();
    const table = await screen.findByRole('table');
    expect(within(table).getByText('AWS prod')).toBeInTheDocument();
    expect(within(table).getByText('http://localhost:9000')).toBeInTheDocument();
  });

  it('shows loading and offers no action while the list has not loaded', async () => {
    s3.accounts.list.mockReturnValue(new Promise(() => {}));
    renderScreen();
    expect(await screen.findByRole('status')).toHaveTextContent(t('common.loading'));
    expect(screen.queryByRole('button', { name: t('accounts.add') })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('transfer.importAccounts') })).not.toBeInTheDocument();
  });

  it('shows the error and offers no action when the list failed', async () => {
    s3.accounts.list.mockResolvedValue({ ok: false, error: { code: 'X', message: 'db down' } });
    renderScreen();
    expect(await screen.findByRole('alert')).toHaveTextContent('db down');
    expect(screen.queryByRole('button', { name: t('accounts.add') })).not.toBeInTheDocument();
  });
});

describe('AccountsScreen add and edit', () => {
  it('adds an account: Test reports ok, Save creates it', async () => {
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: t('accounts.add') }));
    const dialog = await screen.findByRole('dialog', { name: t('accounts.quickAddTitle') });
    await userEvent.type(within(dialog).getByRole('textbox', { name: t('accounts.label') }), 'New');
    await userEvent.type(within(dialog).getByRole('textbox', { name: t('accounts.region') }), 'eu-west-1');
    await userEvent.type(within(dialog).getByRole('textbox', { name: t('accounts.accessKeyId') }), 'AK');
    await userEvent.type(within(dialog).getByLabelText(t('accounts.secretAccessKey')), 'sk');
    await userEvent.click(within(dialog).getByRole('button', { name: t('accounts.testConnection') }));
    expect(await within(dialog).findByText(t('accounts.connectionOk'))).toBeInTheDocument();
    expect(s3.accounts.test).toHaveBeenCalledWith({ label: 'New', provider: 'amazon-s3', region: 'eu-west-1', accessKeyId: 'AK', secretAccessKey: 'sk' });
    await userEvent.click(within(dialog).getByRole('button', { name: t('accounts.add') }));
    await waitFor(() =>
      expect(s3.accounts.create).toHaveBeenCalledWith({ label: 'New', provider: 'amazon-s3', region: 'eu-west-1', accessKeyId: 'AK', secretAccessKey: 'sk' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows a failing Test as an error in the dialog', async () => {
    s3.accounts.test.mockResolvedValue({ ok: false, error: { code: 'Network', message: 'refused' } });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: t('accounts.add') }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox', { name: t('accounts.label') }), 'x');
    await userEvent.click(within(dialog).getByRole('button', { name: t('accounts.testConnection') }));
    expect(await within(dialog).findByText('refused')).toBeInTheDocument();
  });

  it('creates a custom account with endpoint and path-style', async () => {
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: t('accounts.add') }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('combobox'));
    await userEvent.click(await screen.findByRole('option', { name: 'Custom (S3-compatible)' }));
    await userEvent.type(within(dialog).getByRole('textbox', { name: t('accounts.label') }), 'M');
    await userEvent.type(within(dialog).getByRole('textbox', { name: t('accounts.endpointUrl') }), 'http://m:9000');
    await userEvent.type(within(dialog).getByRole('textbox', { name: t('accounts.accessKeyId') }), 'AK');
    await userEvent.type(within(dialog).getByLabelText(t('accounts.secretAccessKey')), 'sk');
    await userEvent.click(within(dialog).getByRole('button', { name: t('accounts.add') }));
    await waitFor(() =>
      expect(s3.accounts.create).toHaveBeenCalledWith({
        label: 'M', provider: 'custom', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'sk', endpoint: 'http://m:9000', forcePathStyle: true,
      }),
    );
  });

  it('keeps the dialog open and toasts when creating fails', async () => {
    s3.accounts.create.mockResolvedValue({ ok: false, error: { code: 'X', message: 'boom' } });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: t('accounts.add') }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox', { name: t('accounts.label') }), 'x');
    await userEvent.type(within(dialog).getByRole('textbox', { name: t('accounts.accessKeyId') }), 'AK');
    await userEvent.type(within(dialog).getByLabelText(t('accounts.secretAccessKey')), 'sk');
    await userEvent.click(within(dialog).getByRole('button', { name: t('accounts.add') }));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith('boom'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('submits once when Save is pressed twice while pending', async () => {
    const pending = deferred<unknown>();
    s3.accounts.create.mockReturnValue(pending.promise);
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: t('accounts.add') }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox', { name: t('accounts.label') }), 'x');
    await userEvent.type(within(dialog).getByRole('textbox', { name: t('accounts.accessKeyId') }), 'AK');
    await userEvent.type(within(dialog).getByLabelText(t('accounts.secretAccessKey')), 'sk{Enter}{Enter}');
    await userEvent.click(within(dialog).getByRole('button', { name: t('accounts.add') }));
    expect(s3.accounts.create).toHaveBeenCalledTimes(1);
    pending.resolve({ ok: true, data: aws });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('edits without a secret change when the secret field stays empty, and never shows the stored secret', async () => {
    renderScreen();
    await rowMenu('AWS prod', t('accounts.edit'));
    const dialog = await screen.findByRole('dialog', { name: t('accounts.editTitle') });
    expect(within(dialog).getByRole('textbox', { name: t('accounts.accessKeyId') })).toHaveValue('AKIAOLD');
    expect(within(dialog).getByLabelText(t('accounts.secretAccessKey'))).toHaveValue('');
    const label = within(dialog).getByRole('textbox', { name: t('accounts.label') });
    await userEvent.clear(label);
    await userEvent.type(label, 'AWS renamed');
    await userEvent.click(within(dialog).getByRole('button', { name: t('accounts.testConnection') }));
    await waitFor(() => expect(s3.accounts.test).toHaveBeenCalled());
    expect(s3.accounts.test.mock.calls[0][0]).toEqual({ id: 'a1', label: 'AWS renamed', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'AKIAOLD' });
    await userEvent.click(within(dialog).getByRole('button', { name: t('accounts.saveChanges') }));
    await waitFor(() => expect(s3.accounts.update).toHaveBeenCalled());
    const sent = s3.accounts.update.mock.calls[0][0];
    expect(sent).toEqual({ id: 'a1', label: 'AWS renamed', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'AKIAOLD' });
    expect('secretAccessKey' in sent).toBe(false);
  });

  it('sends a new secret when one is typed while editing', async () => {
    renderScreen();
    await rowMenu('Local MinIO', t('accounts.edit'));
    const dialog = await screen.findByRole('dialog', { name: t('accounts.editTitle') });
    expect(within(dialog).getByRole('switch', { name: t('accounts.pathStyle') })).toBeChecked();
    await userEvent.type(within(dialog).getByLabelText(t('accounts.secretAccessKey')), 'newsk');
    await userEvent.click(within(dialog).getByRole('button', { name: t('accounts.saveChanges') }));
    await waitFor(() =>
      expect(s3.accounts.update).toHaveBeenCalledWith({
        id: 'a2', label: 'Local MinIO', provider: 'custom', region: 'us-east-1', accessKeyId: 'minio', secretAccessKey: 'newsk', endpoint: 'http://localhost:9000', forcePathStyle: true,
      }),
    );
  });

  it('drops a test result that lands after the dialog was closed', async () => {
    const pending = deferred<unknown>();
    s3.accounts.test.mockReturnValue(pending.promise);
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: t('accounts.add') }));
    let dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: t('accounts.testConnection') }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await userEvent.click(await screen.findByRole('button', { name: t('accounts.add') }));
    dialog = await screen.findByRole('dialog');
    pending.resolve({ ok: true, data: true });
    await new Promise((r) => setTimeout(r, 20));
    expect(within(dialog).queryByText(t('accounts.connectionOk'))).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: t('accounts.testConnection') })).toBeEnabled();
  });
});

describe('AccountsScreen remove', () => {
  it('removes after the confirm and reports the id', async () => {
    renderScreen();
    await rowMenu('AWS prod', t('accounts.remove'));
    const confirm = await screen.findByRole('alertdialog');
    expect(s3.accounts.remove).not.toHaveBeenCalled();
    await userEvent.click(within(confirm).getByRole('button', { name: t('accounts.removeConfirmLabel') }));
    await waitFor(() => expect(s3.accounts.remove).toHaveBeenCalledWith('a1'));
    await waitFor(() => expect(onAccountRemoved).toHaveBeenCalledWith('a1'));
  });

  it('does not report a removal that failed, and toasts the error', async () => {
    s3.accounts.remove.mockResolvedValue({ ok: false, error: { code: 'X', message: 'locked' } });
    renderScreen();
    await rowMenu('AWS prod', t('accounts.remove'));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: t('accounts.removeConfirmLabel') }));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith('locked'));
    expect(onAccountRemoved).not.toHaveBeenCalled();
  });
});

describe('AccountsScreen export', () => {
  async function openExport() {
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Select AWS prod' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Local MinIO' }));
    await userEvent.click(screen.getByRole('button', { name: t('accounts.exportSelected') }));
    return screen.findByRole('dialog', { name: t('transfer.exportTitle') });
  }

  it('generates with the password, then copies and downloads', async () => {
    renderScreen();
    const dialog = await openExport();
    expect(within(dialog).getByText(t('transfer.noPasswordWarning'))).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText(t('transfer.password')), 'pw');
    expect(within(dialog).queryByText(t('transfer.noPasswordWarning'))).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: t('transfer.generate') }));
    expect(await within(dialog).findByLabelText(t('transfer.resultAria'))).toHaveValue('EXPORT-BLOB');
    expect(s3.accounts.export).toHaveBeenCalledWith({ accountIds: ['a1', 'a2'], password: 'pw' });
    await userEvent.click(within(dialog).getByRole('button', { name: t('transfer.copy') }));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith(t('transfer.copied')));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('EXPORT-BLOB');
    await userEvent.click(within(dialog).getByRole('button', { name: t('transfer.download') }));
    expect(s3.saveTextFile).toHaveBeenCalledWith({ defaultName: 's3manager-accounts.txt', contents: 'EXPORT-BLOB' });
  });

  it('exports without a password as undefined, from a row action', async () => {
    renderScreen();
    await rowMenu('Local MinIO', t('accounts.export'));
    const dialog = await screen.findByRole('dialog', { name: t('transfer.exportTitle') });
    await userEvent.click(within(dialog).getByRole('button', { name: t('transfer.generate') }));
    await within(dialog).findByLabelText(t('transfer.resultAria'));
    expect(s3.accounts.export).toHaveBeenCalledWith({ accountIds: ['a2'], password: undefined });
  });

  it('toasts a failed export and a failed download', async () => {
    s3.accounts.export.mockResolvedValueOnce({ ok: false, error: { code: 'X', message: 'no key' } });
    s3.saveTextFile.mockResolvedValue({ ok: false, error: { code: 'IO', message: 'disk full' } });
    renderScreen();
    await rowMenu('Local MinIO', t('accounts.export'));
    const dialog = await screen.findByRole('dialog', { name: t('transfer.exportTitle') });
    await userEvent.click(within(dialog).getByRole('button', { name: t('transfer.generate') }));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith('no key'));
    await userEvent.click(within(dialog).getByRole('button', { name: t('transfer.generate') }));
    await within(dialog).findByLabelText(t('transfer.resultAria'));
    await userEvent.click(within(dialog).getByRole('button', { name: t('transfer.download') }));
    await waitFor(() => expect(notify.fromError).toHaveBeenCalledWith(t('transfer.saveFailed'), { code: 'IO', message: 'disk full' }));
  });

  it('generates once when pressed twice, and drops a result that lands after closing', async () => {
    const pending = deferred<unknown>();
    s3.accounts.export.mockReturnValue(pending.promise);
    renderScreen();
    await rowMenu('Local MinIO', t('accounts.export'));
    let dialog = await screen.findByRole('dialog', { name: t('transfer.exportTitle') });
    const generate = within(dialog).getByRole('button', { name: t('transfer.generate') });
    await userEvent.type(within(dialog).getByLabelText(t('transfer.password')), 'pw');
    await userEvent.click(generate);
    await userEvent.click(generate);
    expect(s3.accounts.export).toHaveBeenCalledTimes(1);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    pending.resolve({ ok: true, data: 'LATE' });
    await rowMenu('Local MinIO', t('accounts.export'));
    dialog = await screen.findByRole('dialog', { name: t('transfer.exportTitle') });
    await new Promise((r) => setTimeout(r, 20));
    expect(within(dialog).queryByLabelText(t('transfer.resultAria'))).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText(t('transfer.password'))).toHaveValue('');
  });
});

describe('AccountsScreen import', () => {
  async function loadFile() {
    await userEvent.click(await screen.findByRole('button', { name: t('transfer.importAccounts') }));
    const dialog = await screen.findByRole('dialog', { name: t('transfer.importTitle') });
    await userEvent.click(within(dialog).getByRole('button', { name: t('transfer.loadFile') }));
    return dialog;
  }

  it('loads a file, previews with duplicates, imports with the chosen mode', async () => {
    renderScreen();
    const dialog = await loadFile();
    await waitFor(() => expect(within(dialog).getByLabelText(t('transfer.pasteAria'))).toHaveValue('plain:XYZ'));
    expect(await within(dialog).findByText(t('transfer.previewCount', { count: 2 }), undefined, { timeout: 3000 })).toBeInTheDocument();
    expect(s3.accounts.importPreview).toHaveBeenCalledWith({ blob: 'plain:XYZ', password: undefined });
    expect(within(dialog).getByText('Fresh')).toBeInTheDocument();
    expect(within(dialog).getByText(t('transfer.nameExists'))).toBeInTheDocument();
    expect(within(dialog).getByText(t('transfer.duplicateWarning', { count: 1 }))).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('radio', { name: t('transfer.duplicateReplace') }));
    await userEvent.click(within(dialog).getByRole('button', { name: t('transfer.import') }));
    await waitFor(() => expect(s3.accounts.import).toHaveBeenCalledWith({ blob: 'plain:XYZ', password: undefined, onDuplicate: 'replace' }));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith(t('transfer.imported', { count: 1 })));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('asks for the password of an encrypted export and shows an incorrect-password error', async () => {
    s3.openTextFile.mockResolvedValue({ ok: true, data: 'enc:ABC' });
    s3.accounts.importPreview.mockResolvedValue({ ok: false, error: { code: 'IncorrectPassword', message: 'bad' } });
    renderScreen();
    const dialog = await loadFile();
    expect(await within(dialog).findByText(t('transfer.incorrectPassword'), undefined, { timeout: 3000 })).toBeInTheDocument();
    expect(within(dialog).getByLabelText(t('transfer.importPassword'))).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: t('transfer.import') })).toBeDisabled();
  });

  it('shows invalid data and keeps Import disabled', async () => {
    s3.accounts.importPreview.mockResolvedValue({ ok: false, error: { code: 'InvalidData', message: 'x' } });
    renderScreen();
    const dialog = await loadFile();
    expect(await within(dialog).findByText(t('transfer.invalidData'), undefined, { timeout: 3000 })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: t('transfer.import') })).toBeDisabled();
  });

  it('keeps the dialog open and shows the error when the import itself fails', async () => {
    s3.accounts.import.mockResolvedValue({ ok: false, error: { code: 'IncorrectPassword', message: 'bad' } });
    renderScreen();
    const dialog = await loadFile();
    await within(dialog).findByText(t('transfer.previewCount', { count: 2 }), undefined, { timeout: 3000 });
    await userEvent.click(within(dialog).getByRole('button', { name: t('transfer.import') }));
    expect(await within(dialog).findByText(t('transfer.incorrectPassword'))).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: t('transfer.importTitle') })).toBeInTheDocument();
  });

  it('imports only once when pressed twice', async () => {
    const pending = deferred<unknown>();
    s3.accounts.import.mockReturnValue(pending.promise);
    renderScreen();
    const dialog = await loadFile();
    await within(dialog).findByText(t('transfer.previewCount', { count: 2 }), undefined, { timeout: 3000 });
    const button = within(dialog).getByRole('button', { name: t('transfer.import') });
    await userEvent.click(button);
    await userEvent.click(button);
    expect(s3.accounts.import).toHaveBeenCalledTimes(1);
    pending.resolve({ ok: true, data: [aws] });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('forgets the pasted data when the dialog closes', async () => {
    renderScreen();
    let dialog = await loadFile();
    await waitFor(() => expect(within(dialog).getByLabelText(t('transfer.pasteAria'))).toHaveValue('plain:XYZ'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole('button', { name: t('transfer.importAccounts') }));
    dialog = await screen.findByRole('dialog', { name: t('transfer.importTitle') });
    expect(within(dialog).getByLabelText(t('transfer.pasteAria'))).toHaveValue('');
  });

  it('toasts when the file cannot be read', async () => {
    s3.openTextFile.mockResolvedValue({ ok: false, error: { code: 'IO', message: 'denied' } });
    renderScreen();
    await loadFile();
    await waitFor(() => expect(notify.fromError).toHaveBeenCalledWith(t('transfer.loadFailed'), { code: 'IO', message: 'denied' }));
  });
});

describe('AccountsScreen keeps no secret after a dialog closes', () => {
  it('account dialog: neither the typed secret nor the test input stays in the mutation cache', async () => {
    const { client } = renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: t('accounts.add') }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox', { name: t('accounts.label') }), 'x');
    await userEvent.type(within(dialog).getByRole('textbox', { name: t('accounts.accessKeyId') }), 'AK');
    await userEvent.type(within(dialog).getByLabelText(t('accounts.secretAccessKey')), 'sk-SECRET');
    await userEvent.click(within(dialog).getByRole('button', { name: t('accounts.testConnection') }));
    await within(dialog).findByText(t('accounts.connectionOk'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(retained(client)).not.toContain('sk-SECRET'));
    // and after a save settles
    await userEvent.click(await screen.findByRole('button', { name: t('accounts.add') }));
    const again = await screen.findByRole('dialog');
    await userEvent.type(within(again).getByRole('textbox', { name: t('accounts.label') }), 'x');
    await userEvent.type(within(again).getByRole('textbox', { name: t('accounts.accessKeyId') }), 'AK');
    await userEvent.type(within(again).getByLabelText(t('accounts.secretAccessKey')), 'sk-SECRET2');
    await userEvent.click(within(again).getByRole('button', { name: t('accounts.add') }));
    await waitFor(() => expect(s3.accounts.create).toHaveBeenCalled());
    await waitFor(() => expect(retained(client)).not.toContain('sk-SECRET2'));
  });

  it('export dialog: neither the password nor the exported string stays', async () => {
    const { client } = renderScreen();
    await rowMenu('Local MinIO', t('accounts.export'));
    const dialog = await screen.findByRole('dialog', { name: t('transfer.exportTitle') });
    await userEvent.type(within(dialog).getByLabelText(t('transfer.password')), 'pw-SECRET');
    await userEvent.click(within(dialog).getByRole('button', { name: t('transfer.generate') }));
    await within(dialog).findByLabelText(t('transfer.resultAria'));
    await waitFor(() => expect(retained(client)).not.toContain('EXPORT-BLOB'));
    expect(retained(client)).not.toContain('pw-SECRET');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(retained(client)).not.toContain('pw-SECRET');
  });

  it('import dialog: neither the pasted blob nor the password stays', async () => {
    const { client } = renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: t('transfer.importAccounts') }));
    const dialog = await screen.findByRole('dialog', { name: t('transfer.importTitle') });
    await userEvent.click(within(dialog).getByRole('button', { name: t('transfer.loadFile') }));
    await within(dialog).findByText(t('transfer.previewCount', { count: 2 }), undefined, { timeout: 3000 });
    await waitFor(() => expect(retained(client)).not.toContain('plain:XYZ'));
    await userEvent.click(within(dialog).getByRole('button', { name: t('transfer.import') }));
    await waitFor(() => expect(s3.accounts.import).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(retained(client)).not.toContain('plain:XYZ');
  });
});
