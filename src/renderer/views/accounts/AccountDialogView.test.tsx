import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from '../../i18n';
import { BrixProviders } from '../../brix/BrixProviders';
import './testSupport';
import { AccountDialogView, type AccountDialogViewProps } from './AccountDialogView';

const t = (key: string): string => i18n.t(key);

function setup(over: Partial<AccountDialogViewProps> = {}) {
  const props: AccountDialogViewProps = {
    open: true,
    initial: {},
    editing: false,
    testState: 'idle',
    onTest: vi.fn(),
    onSave: vi.fn(),
    onClose: vi.fn(),
    ...over,
  };
  const utils = render(
    <BrixProviders language="en">
      <AccountDialogView {...props} />
    </BrixProviders>,
  );
  const rerender = (next: Partial<AccountDialogViewProps>) =>
    utils.rerender(
      <BrixProviders language="en">
        <AccountDialogView {...props} {...next} />
      </BrixProviders>,
    );
  return { props, rerender };
}

const field = (name: string) => screen.getByRole('textbox', { name });

describe('AccountDialogView', () => {
  it('hides Endpoint and Path-style for provider aws', () => {
    setup({ initial: { provider: 'aws' } });
    expect(screen.queryByRole('textbox', { name: t('accounts.endpointUrl') })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: t('accounts.pathStyle') })).not.toBeInTheDocument();
  });

  it('shows Endpoint and Path-style for provider custom', () => {
    setup({ initial: { provider: 'custom', endpoint: 'http://localhost:9000', pathStyle: true } });
    expect(field(t('accounts.endpointUrl'))).toHaveValue('http://localhost:9000');
    expect(screen.getByRole('switch', { name: t('accounts.pathStyle') })).toBeChecked();
  });

  it('keeps hetzner free of Endpoint, like the old form (region is a text field)', () => {
    setup({ initial: { provider: 'hetzner', region: 'fsn1' } });
    expect(screen.queryByRole('textbox', { name: t('accounts.endpointUrl') })).not.toBeInTheDocument();
    expect(field(t('accounts.region'))).toHaveValue('fsn1');
  });

  it('uses the secret placeholder when editing', () => {
    setup({ editing: true, initial: { label: 'X', accessKeyId: 'AK' } });
    expect(screen.getByLabelText(t('accounts.secretAccessKey'))).toHaveAttribute('placeholder', t('accounts.secretPlaceholder'));
  });

  it('disables Save until label, access key and (when adding) secret are set', async () => {
    setup();
    const save = screen.getByRole('button', { name: t('accounts.add') });
    expect(save).toBeDisabled();
    await userEvent.type(field(t('accounts.label')), 'Mine');
    await userEvent.type(field(t('accounts.accessKeyId')), 'AKIA');
    expect(save).toBeDisabled();
    await userEvent.type(screen.getByLabelText(t('accounts.secretAccessKey')), 's3cret');
    expect(save).toBeEnabled();
  });

  it('submits with Enter in a field when Save is enabled', async () => {
    const { props } = setup({ editing: true, initial: { label: 'X', accessKeyId: 'AK', provider: 'aws', region: 'r' } });
    await userEvent.type(field(t('accounts.label')), 'Y{Enter}');
    expect(props.onSave).toHaveBeenCalledTimes(1);
    expect(props.onSave).toHaveBeenCalledWith(expect.objectContaining({ label: 'XY', accessKeyId: 'AK' }));
  });

  it('does nothing on Enter while Save is disabled', async () => {
    const { props } = setup();
    await userEvent.type(field(t('accounts.label')), 'Mine{Enter}');
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it('makes Save the submit button of the form', () => {
    setup({ editing: true, initial: { label: 'X', accessKeyId: 'AK' } });
    const save = screen.getByRole('button', { name: t('accounts.saveChanges') });
    expect(save).toHaveAttribute('type', 'submit');
    expect(save.getAttribute('form')).toBe(field(t('accounts.label')).closest('form')!.id);
  });

  it('requires a non-blank secret when adding', async () => {
    setup();
    await userEvent.type(field(t('accounts.label')), 'Mine');
    await userEvent.type(field(t('accounts.accessKeyId')), 'AKIA');
    await userEvent.type(screen.getByLabelText(t('accounts.secretAccessKey')), '   ');
    expect(screen.getByRole('button', { name: t('accounts.add') })).toBeDisabled();
  });

  it('allows saving an edit with an empty secret', () => {
    setup({ editing: true, initial: { label: 'X', accessKeyId: 'AK' } });
    expect(screen.getByRole('button', { name: t('accounts.saveChanges') })).toBeEnabled();
  });

  it('saves the full form value', async () => {
    const { props } = setup({ initial: { provider: 'custom', region: 'us-east-1' } });
    await userEvent.type(field(t('accounts.label')), 'Mine');
    await userEvent.type(field(t('accounts.endpointUrl')), 'http://x:9000');
    await userEvent.type(field(t('accounts.accessKeyId')), 'AKIA');
    await userEvent.type(screen.getByLabelText(t('accounts.secretAccessKey')), 'sec');
    await userEvent.click(screen.getByRole('button', { name: t('accounts.add') }));
    expect(props.onSave).toHaveBeenCalledWith({
      label: 'Mine',
      provider: 'custom',
      region: 'us-east-1',
      endpoint: 'http://x:9000',
      accessKeyId: 'AKIA',
      secretAccessKey: 'sec',
      pathStyle: true,
    });
  });

  it('omits endpoint and pathStyle from the value for non-custom providers', async () => {
    const { props } = setup({
      editing: true,
      initial: { provider: 'aws', label: 'X', accessKeyId: 'AK', region: 'eu-west-1', endpoint: 'stale' },
    });
    await userEvent.click(screen.getByRole('button', { name: t('accounts.saveChanges') }));
    expect(props.onSave).toHaveBeenCalledWith({
      label: 'X',
      provider: 'aws',
      region: 'eu-west-1',
      accessKeyId: 'AK',
      secretAccessKey: '',
    });
  });

  it('Test connection sends the draft', async () => {
    const { props } = setup({ initial: { label: 'X', accessKeyId: 'AK', provider: 'aws', region: 'r' } });
    await userEvent.click(screen.getByRole('button', { name: t('accounts.testConnection') }));
    expect(props.onTest).toHaveBeenCalledWith(expect.objectContaining({ label: 'X', accessKeyId: 'AK', provider: 'aws' }));
  });

  it('shows the success Callout for ok and the error text for a failure', () => {
    const { rerender } = setup({ testState: 'ok' });
    expect(screen.getByText(t('accounts.connectionOk'))).toBeInTheDocument();
    rerender({ testState: { error: 'Access denied' } });
    expect(screen.getByText('Access denied')).toBeInTheDocument();
    expect(screen.queryByText(t('accounts.connectionOk'))).not.toBeInTheDocument();
  });

  it('disables the test button while testing', () => {
    setup({ testState: 'testing' });
    expect(screen.getByRole('button', { name: new RegExp(t('accounts.testing')) })).toBeDisabled();
  });

  it('re-seeds the draft each time it opens', () => {
    const { rerender } = setup({ open: false, initial: { label: 'First' } });
    rerender({ open: true, initial: { label: 'First' } });
    expect(field(t('accounts.label'))).toHaveValue('First');
    rerender({ open: false, initial: { label: 'Second' } });
    rerender({ open: true, initial: { label: 'Second' } });
    expect(field(t('accounts.label'))).toHaveValue('Second');
  });
});
