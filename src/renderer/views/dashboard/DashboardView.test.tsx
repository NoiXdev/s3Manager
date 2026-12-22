import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from '../../i18n';
import { BrixProviders } from '../../brix/BrixProviders';
import '../accounts/testSupport';
import { DashboardView, type DashboardViewProps } from './DashboardView';

const t = (key: string, opts: Record<string, unknown> = {}): string => i18n.t(key, opts);

function setup(over: Partial<DashboardViewProps> = {}) {
  const props: DashboardViewProps = {
    accounts: [
      { id: 'a1', label: 'Production AWS', provider: 'aws', region: 'eu-central-1', bucketCount: 2, buckets: ['prod-assets', 'prod-logs'] },
      { id: 'a2', label: 'Hetzner Storage', provider: 'hetzner', region: 'fsn1', bucketCount: null },
      { id: 'a3', label: 'Local MinIO', provider: 'custom', region: 'us-east-1', bucketCount: 0, error: 'connect ECONNREFUSED' },
    ],
    totals: { accounts: 3, buckets: 2, providers: 3 },
    onOpenAccount: vi.fn(),
    onOpenBucket: vi.fn(),
    onAddAccount: vi.fn(),
    ...over,
  };
  render(
    <BrixProviders language="en">
      <DashboardView {...props} />
    </BrixProviders>,
  );
  return props;
}

describe('DashboardView', () => {
  it('shows three stat tiles with the totals', () => {
    setup();
    for (const [label, value] of [
      [t('dashboard.accounts'), '3'],
      [t('dashboard.buckets'), '2'],
      [t('dashboard.providers'), '3'],
    ]) {
      const term = screen.getByText(label, { selector: 'dt, dt *' });
      expect(term.closest('dl')).toHaveTextContent(value);
    }
  });

  it('shows provider badges and the bucket count per account', () => {
    setup();
    expect(screen.getByText('Amazon S3')).toBeInTheDocument();
    expect(screen.getByText('Hetzner Object Storage')).toBeInTheDocument();
    expect(screen.getByText(t('dashboard.bucketCount', { count: 2 }))).toBeInTheDocument();
  });

  it('shows the loading text for a null bucket count', () => {
    setup();
    expect(screen.getByText(t('dashboard.loadingBuckets'))).toBeInTheDocument();
  });

  it('shows the load error for a failed account', () => {
    setup();
    expect(screen.getByText(t('dashboard.loadError'))).toBeInTheDocument();
    expect(screen.getByText('connect ECONNREFUSED')).toBeInTheDocument();
  });

  it('opens an account and a bucket', async () => {
    const props = setup();
    const open = screen.getByRole('button', { name: t('dashboard.openAccountAria', { label: 'Production AWS' }) });
    expect(open).toHaveAttribute('data-slot', 'button'); // a Brix Button, not a raw one
    await userEvent.click(open);
    expect(props.onOpenAccount).toHaveBeenCalledWith('a1');
    await userEvent.click(screen.getByRole('button', { name: 'prod-logs' }));
    expect(props.onOpenBucket).toHaveBeenCalledWith('a1', 'prod-logs');
  });

  it('shows an empty state with Add account when there are no accounts', async () => {
    const props = setup({ accounts: [], totals: { accounts: 0, buckets: 0, providers: 0 } });
    const empty = screen.getByText(t('dashboard.emptyTitle')).closest('div') as HTMLElement;
    expect(screen.getByText('Add an account to see its buckets here.')).toBeInTheDocument();
    await userEvent.click(within(empty.parentElement as HTMLElement).getByRole('button', { name: t('accounts.add') }));
    expect(props.onAddAccount).toHaveBeenCalledTimes(1);
  });
});
