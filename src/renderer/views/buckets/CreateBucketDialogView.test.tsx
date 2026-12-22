import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from '../../i18n';
import { BrixProviders } from '../../brix/BrixProviders';
import '../accounts/testSupport';
import { CreateBucketDialogView, isValidBucketName, type CreateBucketDialogViewProps } from './CreateBucketDialogView';

const t = (key: string): string => i18n.t(key);

function setup(over: Partial<CreateBucketDialogViewProps> = {}) {
  const props: CreateBucketDialogViewProps = {
    open: true,
    creating: false,
    error: null,
    onCreate: vi.fn(),
    onClose: vi.fn(),
    ...over,
  };
  render(
    <BrixProviders language="en">
      <CreateBucketDialogView {...props} />
    </BrixProviders>,
  );
  return props;
}

const nameField = () => screen.getByRole('textbox', { name: t('buckets.name') });
const createButton = () => screen.getByRole('button', { name: t('buckets.create') });

describe('isValidBucketName', () => {
  it('keeps the old rules', () => {
    expect(isValidBucketName('my-bucket.1')).toBe(true);
    expect(isValidBucketName('ab')).toBe(false);
    expect(isValidBucketName('Upper')).toBe(false);
    expect(isValidBucketName('a..b')).toBe(false);
    expect(isValidBucketName('192.168.1.1')).toBe(false);
    expect(isValidBucketName('-abc')).toBe(false);
  });
});

describe('CreateBucketDialogView', () => {
  it('renders nothing while closed', () => {
    setup({ open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('disables Create until the name is valid and shows the rules for an invalid name', async () => {
    setup();
    expect(createButton()).toBeDisabled();
    await userEvent.type(nameField(), 'Bad Name');
    expect(screen.getByText(t('buckets.nameRules'))).toBeInTheDocument();
    expect(createButton()).toBeDisabled();
    await userEvent.clear(nameField());
    await userEvent.type(nameField(), 'good-name');
    expect(screen.queryByText(t('buckets.nameRules'))).not.toBeInTheDocument();
    expect(createButton()).toBeEnabled();
  });

  it('creates with the trimmed name and the chosen options', async () => {
    const props = setup();
    await userEvent.type(nameField(), '  logs-2026 ');
    await userEvent.click(screen.getByRole('switch', { name: t('buckets.enableVersioning') }));
    await userEvent.click(createButton());
    expect(props.onCreate).toHaveBeenCalledWith({ name: 'logs-2026', versioning: true, objectLock: false });
  });

  it('turns versioning on and locks it while Object Lock is on', async () => {
    const props = setup();
    await userEvent.type(nameField(), 'locked');
    await userEvent.click(screen.getByRole('switch', { name: t('buckets.enableObjectLock') }));
    const versioning = screen.getByRole('switch', { name: t('buckets.enableVersioning') });
    expect(versioning).toBeChecked();
    expect(versioning).toBeDisabled();
    await userEvent.type(nameField(), '{Enter}');
    expect(props.onCreate).toHaveBeenCalledWith({ name: 'locked', versioning: true, objectLock: true });
  });

  it('offers a region field seeded from regionDefault and sends it', async () => {
    const props = setup({ regionDefault: 'eu-central-1' });
    const region = screen.getByRole('textbox', { name: t('accounts.region') });
    expect(region).toHaveValue('eu-central-1');
    await userEvent.type(nameField(), 'abc');
    await userEvent.click(createButton());
    expect(props.onCreate).toHaveBeenCalledWith({ name: 'abc', region: 'eu-central-1', versioning: false, objectLock: false });
  });

  it('has no region field without regionDefault', () => {
    setup();
    expect(screen.queryByRole('textbox', { name: t('accounts.region') })).not.toBeInTheDocument();
  });

  it('locks Create while creating and shows the error', () => {
    setup({ creating: true, error: 'BucketAlreadyExists' });
    expect(screen.getByText('BucketAlreadyExists')).toBeInTheDocument();
    expect(createButton()).toHaveAttribute('aria-busy', 'true');
  });

  it('does nothing on Enter while the name is invalid', async () => {
    const props = setup();
    await userEvent.type(nameField(), 'x{Enter}');
    expect(props.onCreate).not.toHaveBeenCalled();
  });
});
