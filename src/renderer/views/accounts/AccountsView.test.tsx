import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from '../../i18n';
import { BrixProviders } from '../../brix/BrixProviders';
import type { AccountVM } from '../types';
import './testSupport';
import { AccountsView, type AccountsViewProps } from './AccountsView';

const t = (key: string, opts: Record<string, unknown> = {}): string => i18n.t(key, opts);

const ACCOUNTS: AccountVM[] = [
  { id: 'a1', label: 'Production AWS', provider: 'aws', region: 'eu-central-1' },
  { id: 'a2', label: 'Hetzner Storage', provider: 'hetzner', endpoint: 'https://fsn1.your-objectstorage.com', region: 'fsn1' },
  { id: 'a3', label: 'Local MinIO', provider: 'custom', endpoint: 'http://localhost:9000', region: 'us-east-1' },
];

function setup(over: Partial<AccountsViewProps> = {}) {
  const props: AccountsViewProps = {
    accounts: ACCOUNTS,
    onAdd: vi.fn(),
    onEdit: vi.fn(),
    onRemove: vi.fn(),
    onExport: vi.fn(),
    onImport: vi.fn(),
    ...over,
  };
  render(
    <BrixProviders language="en">
      <AccountsView {...props} />
    </BrixProviders>,
  );
  return props;
}

/** Opens the kebab menu of the row whose label is `label`. */
async function openRowMenu(label: string) {
  await userEvent.click(screen.getByRole('button', { name: `Actions for ${label}` }));
}

describe('AccountsView', () => {
  it('lists label, provider and endpoint for every account', () => {
    setup();
    const table = screen.getByRole('table');
    expect(within(table).getByText('Production AWS')).toBeInTheDocument();
    expect(within(table).getByText('Amazon S3')).toBeInTheDocument();
    expect(within(table).getByText('Hetzner Object Storage')).toBeInTheDocument();
    expect(within(table).getByText('Custom (S3-compatible)')).toBeInTheDocument();
    expect(within(table).getByText('http://localhost:9000')).toBeInTheDocument();
    expect(within(table).getByText('eu-central-1')).toBeInTheDocument();
  });

  it('has Add account and Import header actions', async () => {
    const props = setup();
    await userEvent.click(screen.getByRole('button', { name: t('accounts.add') }));
    await userEvent.click(screen.getByRole('button', { name: t('transfer.importAccounts') }));
    expect(props.onAdd).toHaveBeenCalledTimes(1);
    expect(props.onImport).toHaveBeenCalledTimes(1);
  });

  it('row Edit calls onEdit with the id', async () => {
    const props = setup();
    await openRowMenu('Local MinIO');
    await userEvent.click(screen.getByRole('menuitem', { name: t('accounts.edit') }));
    expect(props.onEdit).toHaveBeenCalledWith('a3');
  });

  it('row Export passes a single id', async () => {
    const props = setup();
    await openRowMenu('Hetzner Storage');
    await userEvent.click(screen.getByRole('menuitem', { name: t('accounts.export') }));
    expect(props.onExport).toHaveBeenCalledWith(['a2']);
  });

  it('Remove asks first, and removes only after confirming', async () => {
    const props = setup();
    await openRowMenu('Production AWS');
    await userEvent.click(screen.getByRole('menuitem', { name: t('accounts.remove') }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent(t('accounts.removeConfirm', { label: 'Production AWS' }));
    expect(props.onRemove).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: t('accounts.removeConfirmLabel') }));
    expect(props.onRemove).toHaveBeenCalledWith('a1');
  });

  it('cancelling the Remove confirmation does not remove', async () => {
    const props = setup();
    await openRowMenu('Production AWS');
    await userEvent.click(screen.getByRole('menuitem', { name: t('accounts.remove') }));
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(props.onRemove).not.toHaveBeenCalled();
  });

  it('exports the selected accounts from the toolbar', async () => {
    const props = setup();
    expect(screen.queryByRole('button', { name: t('accounts.exportSelected') })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Production AWS' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Local MinIO' }));
    await userEvent.click(screen.getByRole('button', { name: t('accounts.exportSelected') }));
    expect(props.onExport).toHaveBeenCalledWith(['a1', 'a3']);
  });

  it('shows an empty state with Add account when there are no accounts', async () => {
    const props = setup({ accounts: [] });
    expect(screen.getByText(t('accounts.emptyTitle'))).toBeInTheDocument();
    const buttons = screen.getAllByRole('button', { name: t('accounts.add') });
    await userEvent.click(buttons[buttons.length - 1]);
    expect(props.onAdd).toHaveBeenCalled();
  });
});
