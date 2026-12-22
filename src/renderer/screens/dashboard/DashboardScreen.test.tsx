import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from '../../i18n';
import { BrixProviders } from '../../brix/BrixProviders';
import '../../views/accounts/testSupport';
import { DashboardScreen } from './DashboardScreen';

const t = (key: string, opts: Record<string, unknown> = {}): string => i18n.t(key, opts);

const accounts = [
  { id: 'acc-1', label: 'AWS prod', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'AK', forcePathStyle: false, createdAt: 1 },
  { id: 'acc-2', label: 'Hetzner', provider: 'hetzner', region: 'fsn1', accessKeyId: 'AK', forcePathStyle: false, createdAt: 2 },
  { id: 'acc-3', label: 'AWS dev', provider: 'amazon-s3', region: 'eu-west-1', accessKeyId: 'AK', forcePathStyle: false, createdAt: 3 },
];

type Handlers = { onOpenAccount: () => void; onOpenBucket: () => void; onAddAccount: () => void };
const handlers = (): Handlers => ({ onOpenAccount: vi.fn(), onOpenBucket: vi.fn(), onAddAccount: vi.fn() });

function setup(props: Partial<Handlers> = {}) {
  const all = { ...handlers(), ...props };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <BrixProviders language="en">
        <DashboardScreen {...all} />
      </BrixProviders>
    </QueryClientProvider>,
  );
  return all;
}

const total = (label: string) => screen.getByText(label, { selector: 'dt, dt *' }).closest('dl') as HTMLElement;

beforeEach(() => {
  (window as unknown as { s3: unknown }).s3 = {
    accounts: { list: vi.fn().mockResolvedValue({ ok: true, data: accounts }) },
    listBuckets: vi.fn((id: string) => {
      if (id === 'acc-1') return Promise.resolve({ ok: true, data: ['assets'] });
      if (id === 'acc-2') return Promise.resolve({ ok: true, data: ['x', 'y'] });
      return Promise.resolve({ ok: false, error: { code: 'AccessDenied', message: 'no access' } });
    }),
  };
});

describe('DashboardScreen', () => {
  it('shows the account total, the buckets that loaded and the distinct providers', async () => {
    setup();
    expect(await screen.findByRole('button', { name: 'assets' })).toBeInTheDocument();
    expect(total(t('dashboard.accounts'))).toHaveTextContent('3');
    expect(total(t('dashboard.buckets'))).toHaveTextContent('3'); // 1 + 2, the failed account counts none
    expect(total(t('dashboard.providers'))).toHaveTextContent('2'); // three accounts, two providers
  });

  it('shows a loading line while the accounts load', () => {
    (window as unknown as { s3: { accounts: { list: unknown } } }).s3.accounts.list = vi.fn(() => new Promise(() => {}));
    setup();
    expect(screen.getByRole('status')).toHaveTextContent(t('common.loading'));
    expect(screen.queryByRole('button', { name: t('accounts.add') })).not.toBeInTheDocument();
  });

  it('shows the error instead of an empty state when the accounts cannot be read', async () => {
    (window as unknown as { s3: { accounts: { list: unknown } } }).s3.accounts.list = vi
      .fn()
      .mockResolvedValue({ ok: false, error: { code: 'Locked', message: 'keychain locked' } });
    setup();
    expect(await screen.findByRole('alert')).toHaveTextContent('keychain locked');
    expect(screen.queryByText(t('dashboard.emptyTitle'))).not.toBeInTheDocument();
  });

  it('marks a row as loading, then shows the failure of one account without hiding the others', async () => {
    let release: (value: unknown) => void = () => {};
    const s3 = (window as unknown as { s3: { listBuckets: ReturnType<typeof vi.fn> } }).s3;
    const original = s3.listBuckets.getMockImplementation() as (id: string) => Promise<unknown>;
    s3.listBuckets.mockImplementation((id: string) =>
      id === 'acc-2' ? new Promise((resolve) => (release = resolve)) : original(id),
    );
    setup();
    const loading = (await screen.findByText(t('dashboard.loadingBuckets'))).closest('li') as HTMLElement;
    expect(loading).toHaveTextContent('Hetzner');
    const failed = (await screen.findByText(t('dashboard.loadError'))).closest('li') as HTMLElement;
    expect(failed).toHaveTextContent('AWS dev');
    expect(failed).toHaveTextContent('no access');
    expect(within(failed).queryByRole('button', { name: /^(assets|x|y)$/ })).not.toBeInTheDocument();
    release({ ok: true, data: ['x', 'y'] });
    expect(await screen.findByRole('button', { name: 'x' })).toBeInTheDocument();
  });

  it('opens the account and a bucket by their ids', async () => {
    const { onOpenAccount, onOpenBucket } = setup();
    await userEvent.click(await screen.findByRole('button', { name: 'assets' }));
    expect(onOpenBucket).toHaveBeenCalledWith('acc-1', 'assets');
    await userEvent.click(screen.getByRole('button', { name: t('dashboard.openAccountAria', { label: 'Hetzner' }) }));
    expect(onOpenAccount).toHaveBeenCalledWith('acc-2');
  });

  it('shows the onboarding empty state with an add-account action', async () => {
    (window as unknown as { s3: { accounts: { list: unknown } } }).s3.accounts.list = vi.fn().mockResolvedValue({ ok: true, data: [] });
    const { onAddAccount } = setup();
    expect(await screen.findByText(t('dashboard.emptyTitle'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t('accounts.add') }));
    expect(onAddAccount).toHaveBeenCalled();
  });
});
