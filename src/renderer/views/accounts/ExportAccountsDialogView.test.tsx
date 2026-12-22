import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from '../../i18n';
import { BrixProviders } from '../../brix/BrixProviders';
import './testSupport';
import { ExportAccountsDialogView, type ExportAccountsDialogViewProps } from './ExportAccountsDialogView';

const t = (key: string): string => i18n.t(key);

function setup(over: Partial<ExportAccountsDialogViewProps> = {}) {
  const props: ExportAccountsDialogViewProps = {
    open: true,
    count: 2,
    password: '',
    onPasswordChange: vi.fn(),
    generating: false,
    result: null,
    onGenerate: vi.fn(),
    onCopy: vi.fn(),
    onDownload: vi.fn(),
    onClose: vi.fn(),
    ...over,
  };
  render(
    <BrixProviders language="en">
      <ExportAccountsDialogView {...props} />
    </BrixProviders>,
  );
  return props;
}

describe('ExportAccountsDialogView', () => {
  it('warns when the password is empty', () => {
    setup();
    expect(screen.getByText(t('transfer.noPasswordWarning'))).toBeInTheDocument();
  });

  it('drops the warning once a password is set and reports changes', async () => {
    const props = setup({ password: 'x' });
    expect(screen.queryByText(t('transfer.noPasswordWarning'))).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(t('transfer.password')), 'y');
    expect(props.onPasswordChange).toHaveBeenCalledWith('xy');
  });

  it('generates the export', async () => {
    const props = setup();
    await userEvent.click(screen.getByRole('button', { name: t('transfer.generate') }));
    expect(props.onGenerate).toHaveBeenCalledTimes(1);
  });

  it('disables Generate while generating', () => {
    setup({ generating: true });
    expect(screen.getByRole('button', { name: t('transfer.generate') })).toBeDisabled();
  });

  it('shows the result read-only in a monospace box with Copy and Download', async () => {
    const props = setup({ result: 'enc:abc123' });
    const box = screen.getByLabelText(t('transfer.resultAria'));
    expect(box).toHaveValue('enc:abc123');
    expect(box).toHaveAttribute('readonly');
    expect(box.className).toContain('font-mono');
    expect(screen.queryByRole('button', { name: t('transfer.generate') })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t('transfer.copy') }));
    await userEvent.click(screen.getByRole('button', { name: t('transfer.download') }));
    expect(props.onCopy).toHaveBeenCalledTimes(1);
    expect(props.onDownload).toHaveBeenCalledTimes(1);
  });
});
