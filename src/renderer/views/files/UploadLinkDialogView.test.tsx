import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from '../../i18n';
import { BrixProviders } from '../../brix/BrixProviders';
import '../accounts/testSupport';
import { UploadLinkDialogView, type UploadLinkDialogViewProps } from './UploadLinkDialogView';

const t = (key: string): string => i18n.t(key);

Element.prototype.releasePointerCapture ??= () => undefined;

function setup(over: Partial<UploadLinkDialogViewProps> = {}) {
  const props: UploadLinkDialogViewProps = {
    open: true,
    prefix: 'inbox/',
    fileName: '',
    onFileNameChange: vi.fn(),
    expiry: 3600,
    onExpiryChange: vi.fn(),
    generating: false,
    url: null,
    error: null,
    onGenerate: vi.fn(),
    onCopy: vi.fn(),
    onClose: vi.fn(),
    ...over,
  };
  render(
    <BrixProviders language="en">
      <UploadLinkDialogView {...props} />
    </BrixProviders>,
  );
  return props;
}

const generate = () => screen.getByRole('button', { name: t('files.uploadLink.generateLink') });

describe('UploadLinkDialogView', () => {
  it('reports file name changes and disables Generate without a valid name', async () => {
    const props = setup();
    expect(generate()).toBeDisabled();
    await userEvent.type(screen.getByRole('textbox', { name: t('files.uploadLink.fileName') }), 'a');
    expect(props.onFileNameChange).toHaveBeenCalledWith('a');
  });

  it('refuses a name with a slash', () => {
    setup({ fileName: 'a/b.txt' });
    expect(generate()).toBeDisabled();
  });

  it('shows where the upload goes and generates', async () => {
    const props = setup({ fileName: ' report Q3+.pdf ' });
    expect(screen.getByText('inbox/report Q3+.pdf')).toBeInTheDocument();
    await userEvent.click(generate());
    expect(props.onGenerate).toHaveBeenCalled();
  });

  it('offers the old expiry options and reports a change in seconds', async () => {
    const props = setup();
    await userEvent.click(screen.getByRole('combobox', { name: t('files.uploadLink.expiry') }));
    for (const key of ['expiry1h', 'expiry24h', 'expiry7d']) {
      expect(await screen.findByRole('option', { name: t(`files.uploadLink.${key}`) })).toBeInTheDocument();
    }
    await userEvent.click(screen.getByRole('option', { name: t('files.uploadLink.expiry7d') }));
    expect(props.onExpiryChange).toHaveBeenCalledWith(604800);
  });

  it('shows the generated URL with Copy', async () => {
    const props = setup({ fileName: 'a.txt', url: 'https://example.test/put?sig=1' });
    expect(screen.getByRole('textbox', { name: t('files.uploadLink.uploadUrlAria') })).toHaveValue('https://example.test/put?sig=1');
    await userEvent.click(screen.getByRole('button', { name: t('files.uploadLink.copy') }));
    expect(props.onCopy).toHaveBeenCalled();
  });

  it('marks Generate busy and shows the error', () => {
    setup({ fileName: 'a.txt', generating: true, error: 'AccessDenied' });
    expect(generate()).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('AccessDenied')).toBeInTheDocument();
  });
});
