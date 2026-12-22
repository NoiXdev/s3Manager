import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from '../../i18n';
import { BrixProviders } from '../../brix/BrixProviders';
import type { AccountVM, BucketVM, EndpointVM } from '../types';
import { SyncView, type SyncViewProps } from './SyncView';

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver;
}
if (typeof Element.prototype.scrollIntoView !== 'function') Element.prototype.scrollIntoView = () => undefined;
if (typeof Element.prototype.hasPointerCapture !== 'function') Element.prototype.hasPointerCapture = () => false;
if (typeof Element.prototype.releasePointerCapture !== 'function') Element.prototype.releasePointerCapture = () => undefined;

const ACCOUNTS: AccountVM[] = [
  { id: 'a1', label: 'Acme AWS', provider: 'aws', region: 'eu-central-1' },
  { id: 'a2', label: 'Hetzner Lab', provider: 'hetzner', region: 'fsn1' },
];
const BUCKETS: Record<string, BucketVM[]> = {
  a1: [{ name: 'logs', objectLock: false, versioning: 'unversioned' }],
  a2: [{ name: 'media', objectLock: false, versioning: 'enabled' }],
};
const EP = (accountId: string, bucket: string, prefix = ''): EndpointVM => ({ accountId, bucket, prefix });
const EMPTY: EndpointVM = { accountId: null, bucket: null, prefix: '' };

function setup(over: Partial<SyncViewProps> = {}) {
  const on = { change: vi.fn(), chooseDir: vi.fn(), preview: vi.fn(), run: vi.fn(), cancel: vi.fn() };
  const props: SyncViewProps = {
    tab: 'bucket',
    onTabChange: vi.fn(),
    source: EP('a1', 'logs'),
    dest: EP('a2', 'media'),
    local: { dir: null, direction: 'upload', endpoint: EMPTY },
    accounts: ACCOUNTS,
    bucketsFor: (id) => BUCKETS[id] ?? [],
    validation: null,
    plan: null,
    planning: false,
    run: null,
    result: null,
    on,
    ...over,
  };
  render(
    <BrixProviders language="en">
      <SyncView {...props} />
    </BrixProviders>,
  );
  return props;
}

const t = (key: string, opts: Record<string, unknown> = {}): string => i18n.t(key, opts);
const btn = (key: string) => screen.getByRole('button', { name: t(key) });
const PLAN = { toCopy: 3, upToDate: 2, bytes: 2048, sample: [] };
const RUN = { phase: 'copying' as const, copied: 2, total: 5, bytesCopied: 1024, bytesTotal: 4096, currentKey: 'photos/a b+c.jpg' };

describe('SyncView', () => {
  it('shows the identical message and disables Preview', () => {
    setup({ validation: 'identical' });
    expect(screen.getByText(t('sync.identical'))).toBeInTheDocument();
    expect(btn('sync.preview')).toBeDisabled();
  });

  it('shows the overlap message and disables Preview', () => {
    setup({ validation: 'overlap' });
    expect(screen.getByText(t('sync.overlap'))).toBeInTheDocument();
    expect(btn('sync.preview')).toBeDisabled();
  });

  it('previews when both endpoints are complete', async () => {
    const props = setup();
    await userEvent.click(btn('sync.preview'));
    expect(props.on.preview).toHaveBeenCalledTimes(1);
  });

  it('disables Preview while an endpoint is incomplete', () => {
    setup({ dest: EMPTY });
    expect(btn('sync.preview')).toBeDisabled();
  });

  it('shows the plan summary and enables Run only when something is to copy', async () => {
    const props = setup({ plan: PLAN });
    expect(screen.getByText(t('sync.planSummary', { toCopy: 3, upToDate: 2, bytes: '2.0 KB' }))).toBeInTheDocument();
    await userEvent.click(btn('sync.runSync'));
    expect(props.on.run).toHaveBeenCalledTimes(1);
  });

  it('lists the sample operations with translated reasons', () => {
    setup({
      plan: {
        ...PLAN,
        sample: [
          { relKey: 'a b/ü+1.txt', reason: 'missing' },
          { relKey: 'c.bin', reason: 'size' },
        ],
      },
    });
    const list = screen.getByRole('list');
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getByText('a b/ü+1.txt')).toBeInTheDocument();
    expect(within(list).getByText(t('sync.reason.missing'))).toBeInTheDocument();
    expect(within(list).getByText(t('sync.reason.size'))).toBeInTheDocument();
    expect(t('sync.reason.missing')).not.toBe('sync.reason.missing');
  });

  it('renders no list for an empty sample', () => {
    setup({ plan: PLAN });
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('shows alreadyInSync and keeps Run disabled when nothing is to copy', () => {
    setup({ plan: { toCopy: 0, upToDate: 7, bytes: 0, sample: [] } });
    expect(screen.getByText(t('sync.alreadyInSync', { count: 7 }))).toBeInTheDocument();
    expect(btn('sync.runSync')).toBeDisabled();
  });

  it('keeps Run disabled without a plan and with a validation error', () => {
    setup({ plan: PLAN, validation: 'overlap' });
    expect(btn('sync.runSync')).toBeDisabled();
  });

  it('shows the computing hint while planning and disables Preview', () => {
    setup({ planning: true });
    expect(screen.getByText(t('sync.computingPlan'))).toBeInTheDocument();
    expect(btn('sync.preview')).toBeDisabled();
  });

  it('shows a determinate progress bar and the current key while copying', () => {
    setup({ plan: PLAN, run: RUN });
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '40');
    expect(screen.getByText('photos/a b+c.jpg')).toBeInTheDocument();
  });

  it('shows an indeterminate bar while listing', () => {
    setup({ run: { ...RUN, phase: 'listing', currentKey: undefined } });
    const bar = screen.getByRole('progressbar');
    expect(bar).not.toHaveAttribute('aria-valuenow');
    expect(screen.getByText(t('sync.status.listing'))).toBeInTheDocument();
  });

  it('disables the endpoints, Preview and Run while running, and Cancel calls on.cancel', async () => {
    const props = setup({ plan: PLAN, run: RUN });
    expect(btn('sync.preview')).toBeDisabled();
    expect(btn('sync.runSync')).toBeDisabled();
    expect(screen.getByRole('combobox', { name: t('sync.endpoint.accountAria', { label: t('sync.source') }) })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: t('sync.endpoint.prefixAria', { label: t('sync.source') }) })).toBeDisabled();
    await userEvent.click(btn('common.cancel'));
    expect(props.on.cancel).toHaveBeenCalledTimes(1);
  });

  it('shows no Cancel button when idle', () => {
    setup();
    expect(screen.queryByRole('button', { name: t('common.cancel') })).not.toBeInTheDocument();
  });

  it.each([
    ['success', 'bg-success/10', { copied: 3, bytes: 2048, failed: 0, canceled: false }, 'Copied 3 object(s), 2.0 KB'],
    ['warning', 'bg-warning/10', { copied: 1, bytes: 10, failed: 0, canceled: true }, 'Canceled — Copied 1 object(s), 10 B'],
    ['danger', 'bg-destructive/10', { copied: 1, bytes: 10, failed: 2, canceled: false }, 'Copied 1 object(s), 10 B · 2 failed'],
    ['danger (canceled and failed)', 'bg-destructive/10', { copied: 1, bytes: 10, failed: 1, canceled: true }, 'Canceled — Copied 1 object(s), 10 B · 1 failed'],
  ])('shows a %s result callout', (_name, toneClass, result, text) => {
    setup({ result });
    const body = screen.getByText(text);
    expect(body.closest(`[class*="${toneClass}"]`)).not.toBeNull();
  });

  it('clears the bucket when the account changes', async () => {
    const props = setup();
    await userEvent.click(screen.getByRole('combobox', { name: t('sync.endpoint.accountAria', { label: t('sync.source') }) }));
    await userEvent.click(await screen.findByRole('option', { name: 'Hetzner Lab' }));
    expect(props.on.change).toHaveBeenCalledWith({ source: { accountId: 'a2', bucket: null, prefix: '' } });
  });

  it('reports a prefix edit for the destination', async () => {
    const props = setup();
    await userEvent.type(screen.getByRole('textbox', { name: t('sync.endpoint.prefixAria', { label: t('sync.destination') }) }), 'x');
    expect(props.on.change).toHaveBeenCalledWith({ dest: { ...EP('a2', 'media'), prefix: 'x' } });
  });

  it('on the local tab chooses a folder, shows its path and changes direction', async () => {
    const props = setup({ tab: 'local', local: { dir: '/home/me/photos', direction: 'upload', endpoint: EP('a1', 'logs') } });
    expect(screen.getByText('/home/me/photos')).toBeInTheDocument();
    await userEvent.click(btn('sync.folder.choose'));
    expect(props.on.chooseDir).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('radio', { name: t('sync.download') }));
    expect(props.on.change).toHaveBeenCalledWith({ direction: 'download' });
  });

  it('on the local tab shows the no-folder text and requires a folder to preview', () => {
    setup({ tab: 'local', local: { dir: null, direction: 'upload', endpoint: EP('a1', 'logs') } });
    expect(screen.getByText(t('sync.folder.none'))).toBeInTheDocument();
    expect(btn('sync.preview')).toBeDisabled();
  });

  it('on the local tab ignores bucket-tab validation', () => {
    setup({ tab: 'local', validation: 'identical', local: { dir: '/x', direction: 'upload', endpoint: EP('a1', 'logs') } });
    expect(screen.queryByText(t('sync.identical'))).not.toBeInTheDocument();
    expect(btn('sync.preview')).toBeEnabled();
  });

  it('does not switch tabs while a run is active', async () => {
    const props = setup({ plan: PLAN, run: RUN });
    const local = screen.getByRole('tab', { name: t('sync.tabLocal') });
    await userEvent.click(local);
    expect(props.onTabChange).not.toHaveBeenCalled();
  });

  it('lists the failed objects with key, code and message', () => {
    setup({
      result: {
        copied: 1,
        bytes: 10,
        failed: 2,
        canceled: false,
        failures: [
          { key: 'a b/ü+1.txt', code: 'AccessDenied', message: 'no' },
          { key: 'c.bin', code: 'Timeout', message: 'slow' },
        ],
      },
    });
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('a b/ü+1.txt');
    expect(items[0]).toHaveTextContent('AccessDenied: no');
    expect(items[1]).toHaveTextContent('c.bin');
  });

  it('reports tab changes', async () => {
    const props = setup();
    await userEvent.click(screen.getByRole('tab', { name: t('sync.tabLocal') }));
    expect(props.onTabChange).toHaveBeenCalledWith('local');
  });
});
void within;
