import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from '../../i18n';
import { BrixProviders } from '../../brix/BrixProviders';
import './testSupport';
import { ImportAccountsDialogView, type ImportAccountsDialogViewProps } from './ImportAccountsDialogView';

const t = (key: string, opts: Record<string, unknown> = {}): string => i18n.t(key, opts);

function setup(over: Partial<ImportAccountsDialogViewProps> = {}) {
  const props: ImportAccountsDialogViewProps = {
    open: true,
    blob: '',
    onBlobChange: vi.fn(),
    onLoadFile: vi.fn(),
    encrypted: false,
    password: '',
    onPasswordChange: vi.fn(),
    checking: false,
    previewError: null,
    preview: null,
    duplicateMode: 'skip',
    onDuplicateModeChange: vi.fn(),
    importing: false,
    onImport: vi.fn(),
    onClose: vi.fn(),
    ...over,
  };
  render(
    <BrixProviders language="en">
      <ImportAccountsDialogView {...props} />
    </BrixProviders>,
  );
  return props;
}

const PREVIEW = [
  { label: 'Prod', provider: 'aws' as const, exists: false },
  { label: 'Local MinIO', provider: 'custom' as const, exists: true },
];

describe('ImportAccountsDialogView', () => {
  it('reports pasted text and loads a file', async () => {
    const props = setup();
    await userEvent.type(screen.getByLabelText(t('transfer.pasteAria')), 'a');
    expect(props.onBlobChange).toHaveBeenCalledWith('a');
    await userEvent.click(screen.getByRole('button', { name: t('transfer.loadFile') }));
    expect(props.onLoadFile).toHaveBeenCalled();
  });

  it('shows the password field only when encrypted, with the hint until a preview exists', () => {
    setup({ encrypted: true });
    expect(screen.getByLabelText(t('transfer.importPassword'))).toBeInTheDocument();
    expect(screen.getByText(t('transfer.encryptedHint'))).toBeInTheDocument();
  });

  it('has no password field for plain exports', () => {
    setup({ blob: 'x', preview: PREVIEW });
    expect(screen.queryByLabelText(t('transfer.importPassword'))).not.toBeInTheDocument();
    expect(screen.queryByText(t('transfer.encryptedHint'))).not.toBeInTheDocument();
  });

  it('shows the checking state and the preview error', () => {
    setup({ checking: true });
    expect(screen.getByText(t('transfer.checking'))).toBeInTheDocument();
  });

  it('shows a preview error', () => {
    setup({ previewError: 'Incorrect password.' });
    expect(screen.getByText('Incorrect password.')).toBeInTheDocument();
  });

  it('lists the preview with provider badges, the count and name-exists markers', () => {
    setup({ blob: 'x', preview: PREVIEW });
    expect(screen.getByText(t('transfer.previewCount', { count: 2 }))).toBeInTheDocument();
    expect(screen.getByText('Prod')).toBeInTheDocument();
    expect(screen.getByText('Amazon S3')).toBeInTheDocument();
    expect(screen.getByText('Custom (S3-compatible)')).toBeInTheDocument();
    expect(screen.getAllByText(t('transfer.nameExists'))).toHaveLength(1);
  });

  it('shows the duplicate mode and warning only when some row exists', async () => {
    const props = setup({ blob: 'x', preview: PREVIEW });
    expect(screen.getByText(t('transfer.duplicateWarning', { count: 1 }))).toBeInTheDocument();
    expect(i18n.getFixedT('en')('transfer.duplicateWarning', { count: 1 })).toBe('1 name already exists');
    await userEvent.click(screen.getByRole('radio', { name: t('transfer.duplicateReplace') }));
    expect(props.onDuplicateModeChange).toHaveBeenCalledWith('replace');
  });

  it('hides the duplicate choice when nothing exists', () => {
    setup({ blob: 'x', preview: [PREVIEW[0]] });
    expect(screen.queryByText(t('transfer.duplicateMode'))).not.toBeInTheDocument();
  });

  it('disables Import until a preview with at least one account exists', async () => {
    setup({ preview: [] });
    expect(screen.getByRole('button', { name: t('transfer.import') })).toBeDisabled();
  });

  it('imports from a valid preview', async () => {
    const props = setup({ blob: 'x', preview: PREVIEW });
    const button = screen.getByRole('button', { name: t('transfer.import') });
    expect(button).toBeEnabled();
    await userEvent.click(button);
    expect(props.onImport).toHaveBeenCalledTimes(1);
  });
});
