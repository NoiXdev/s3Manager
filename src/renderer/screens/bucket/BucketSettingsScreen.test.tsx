import { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProviders } from '../../AppProviders';
import i18n from '../../i18n';
import { notify } from '../../lib/notify';
import type { BucketSettingsTab } from '../../views/bucket/BucketSettingsView';
import { BucketSettingsScreen } from './BucketSettingsScreen';

vi.mock('../../lib/notify', () => ({
  notify: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), fromError: vi.fn() },
}));

Element.prototype.scrollIntoView ??= () => undefined;
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => undefined;
// CodeMirror measures text through ranges, which jsdom does not lay out.
const emptyRects = () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] }) as unknown as DOMRectList;
Range.prototype.getClientRects ??= emptyRects;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const t = (key: string): string => i18n.t(key);
const ok = <T,>(data: T) => ({ ok: true, data });
const fail = (code: string, message: string) => ({ ok: false, error: { code, message } });

const RULE = {
  id: null,
  allowedOrigins: ['https://app.example.com'],
  allowedMethods: ['GET'],
  allowedHeaders: [],
  exposeHeaders: [],
  maxAgeSeconds: 3600,
};

let s3: Record<string, ReturnType<typeof vi.fn>>;
let onBack: ReturnType<typeof vi.fn<() => void>>;
let client: QueryClient;

beforeEach(() => {
  vi.mocked(notify.success).mockClear();
  vi.mocked(notify.fromError).mockClear();
  onBack = vi.fn<() => void>();
  s3 = {
    getBucketCors: vi.fn().mockResolvedValue(ok([RULE])),
    putBucketCors: vi.fn().mockResolvedValue(ok(true)),
    deleteBucketCors: vi.fn().mockResolvedValue(ok(true)),
    getBucketVersioning: vi.fn().mockResolvedValue(ok({ status: 'Unversioned' })),
    putBucketVersioning: vi.fn().mockResolvedValue(ok(true)),
    getObjectLockConfig: vi.fn().mockResolvedValue(
      ok({ enabled: true, defaultRetention: { mode: 'GOVERNANCE', days: 30, years: null } }),
    ),
    putObjectLockConfig: vi.fn().mockResolvedValue(ok(true)),
    onUploadProgress: vi.fn(() => () => {}),
    onDownloadProgress: vi.fn(() => () => {}),
    onSyncProgress: vi.fn(() => () => {}),
  };
  (window as unknown as { s3: unknown }).s3 = s3;
});

function Screen({ initial = 'cors' }: { initial?: BucketSettingsTab }) {
  const [tab, setTab] = useState<BucketSettingsTab>(initial);
  return <BucketSettingsScreen accountId="acc" bucket="assets" tab={tab} onTabChange={setTab} onBack={onBack} />;
}

function renderScreen(initial?: BucketSettingsTab) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AppProviders>
        <Screen initial={initial} />
      </AppProviders>
    </QueryClientProvider>,
  );
}

const save = () => screen.getByRole('button', { name: t('cors.save') });

describe('BucketSettingsScreen', () => {
  it('goes back to the files', async () => {
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: t('bucketSettings.back') }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  describe('CORS', () => {
    it('loads the rules into the form and saves an edit', async () => {
      renderScreen();
      expect(await screen.findByRole('checkbox', { name: 'GET' })).toBeChecked();
      expect(s3.getBucketCors).toHaveBeenCalledWith({ accountId: 'acc', bucket: 'assets' });
      await userEvent.click(screen.getByRole('checkbox', { name: 'PUT' }));
      await userEvent.click(save());
      await waitFor(() =>
        expect(s3.putBucketCors).toHaveBeenCalledWith({
          accountId: 'acc',
          bucket: 'assets',
          rules: [{ ...RULE, allowedMethods: ['GET', 'PUT'] }],
        }),
      );
      expect(notify.success).toHaveBeenCalledWith(t('cors.saved'));
    });

    it('keeps the IDs of untouched rules when one rule is edited and saved', async () => {
      const second = { ...RULE, id: 'second', allowedOrigins: ['https://b.example'] };
      s3.getBucketCors.mockResolvedValue(ok([{ ...RULE, id: 'first' }, second]));
      renderScreen();
      const [firstPut] = await screen.findAllByRole('checkbox', { name: 'PUT' });
      await userEvent.click(firstPut);
      await userEvent.click(save());
      await waitFor(() =>
        expect(s3.putBucketCors).toHaveBeenCalledWith({
          accountId: 'acc',
          bucket: 'assets',
          rules: [{ ...RULE, id: 'first', allowedMethods: ['GET', 'PUT'] }, second],
        }),
      );
    });

    it('sends an ID typed in JSON mode', async () => {
      renderScreen();
      await screen.findByRole('checkbox', { name: 'GET' });
      await userEvent.click(screen.getByRole('radio', { name: t('cors.modeJson') }));
      const editor = await screen.findByRole('textbox', { name: t('cors.jsonAria') });
      await userEvent.click(editor);
      await userEvent.keyboard('{Control>}a{/Control}');
      await userEvent.paste('[{"ID":"typed","AllowedMethods":["GET"],"AllowedOrigins":["*"]}]');
      await waitFor(() => expect(save()).toBeEnabled());
      await userEvent.click(save());
      await waitFor(() =>
        expect(s3.putBucketCors).toHaveBeenCalledWith({
          accountId: 'acc',
          bucket: 'assets',
          rules: [{ id: 'typed', allowedMethods: ['GET'], allowedOrigins: ['*'], allowedHeaders: [], exposeHeaders: [], maxAgeSeconds: null }],
        }),
      );
    });

    it('clears all rules after the confirmation', async () => {
      s3.deleteBucketCors.mockImplementation(async () => {
        s3.getBucketCors.mockResolvedValue(ok([]));
        return ok(true);
      });
      renderScreen();
      await userEvent.click(await screen.findByRole('button', { name: t('cors.clearAll') }));
      expect(s3.deleteBucketCors).not.toHaveBeenCalled();
      const dialog = await screen.findByRole('alertdialog');
      await userEvent.click(within(dialog).getByRole('button', { name: t('cors.clearConfirmLabel') }));
      await waitFor(() => expect(s3.deleteBucketCors).toHaveBeenCalledWith({ accountId: 'acc', bucket: 'assets' }));
      expect(notify.success).toHaveBeenCalledWith(t('cors.cleared'));
      expect(await screen.findByText(t('cors.empty'))).toBeInTheDocument();
    });

    it('reports a failed save as an error toast', async () => {
      s3.putBucketCors.mockResolvedValue(fail('AccessDenied', 'nope'));
      renderScreen();
      await screen.findByRole('checkbox', { name: 'GET' });
      await userEvent.click(save());
      await waitFor(() => expect(notify.fromError).toHaveBeenCalled());
      expect(notify.success).not.toHaveBeenCalled();
    });

    it('disables Save and the Form switch while the JSON is invalid, and shows the parsed rules once valid', async () => {
      renderScreen();
      await screen.findByRole('checkbox', { name: 'GET' });
      await userEvent.click(screen.getByRole('radio', { name: t('cors.modeJson') }));
      const editor = await screen.findByRole('textbox', { name: t('cors.jsonAria') });
      await userEvent.click(editor);
      await userEvent.keyboard('{Control>}a{/Control}[[');
      expect(await screen.findByText(/Invalid JSON/)).toBeInTheDocument();
      expect(save()).toBeDisabled();
      expect(screen.getByRole('radio', { name: t('cors.modeForm') })).toBeDisabled();

      await userEvent.keyboard('{Control>}a{/Control}');
      await userEvent.paste('[{"AllowedMethods":["DELETE"],"AllowedOrigins":["https://x.example"]}]');
      await waitFor(() => expect(screen.getByRole('radio', { name: t('cors.modeForm') })).toBeEnabled());
      expect(save()).toBeEnabled();
      await userEvent.click(screen.getByRole('radio', { name: t('cors.modeForm') }));
      expect(await screen.findByRole('checkbox', { name: 'DELETE' })).toBeChecked();
      expect(screen.getByRole('checkbox', { name: 'GET' })).not.toBeChecked();
    });

    it('keeps a draft edit across an unrelated re-render', async () => {
      const view = renderScreen();
      await userEvent.click(await screen.findByRole('checkbox', { name: 'PUT' }));
      view.rerender(
        <QueryClientProvider client={client}>
          <AppProviders>
            <Screen />
          </AppProviders>
        </QueryClientProvider>,
      );
      expect(screen.getByRole('checkbox', { name: 'PUT' })).toBeChecked();
    });

    it('shows a loading line and no Save while the rules are being read', async () => {
      s3.getBucketCors.mockReturnValue(new Promise(() => {}));
      renderScreen();
      expect(await screen.findByRole('status')).toHaveTextContent(t('common.loading'));
      expect(screen.queryByRole('button', { name: t('cors.save') })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: t('cors.clearAll') })).not.toBeInTheDocument();
    });

    it('shows the error and no Save when the rules cannot be read', async () => {
      s3.getBucketCors.mockResolvedValue(fail('AccessDenied', 'nope'));
      renderScreen();
      expect(await screen.findByRole('alert')).toHaveTextContent('AccessDenied: nope');
      expect(screen.queryByRole('button', { name: t('cors.save') })).not.toBeInTheDocument();
      expect(s3.putBucketCors).not.toHaveBeenCalled();
    });
  });

  describe('versioning', () => {
    it('enables versioning', async () => {
      renderScreen('versioning');
      await userEvent.click(await screen.findByRole('button', { name: t('versioning.enable') }));
      await waitFor(() =>
        expect(s3.putBucketVersioning).toHaveBeenCalledWith({ accountId: 'acc', bucket: 'assets', enabled: true }),
      );
      expect(notify.success).toHaveBeenCalledWith(t('versioning.enabled'));
    });

    it('sends one change only while versioning is being changed', async () => {
      s3.putBucketVersioning.mockReturnValue(new Promise(() => {}));
      renderScreen('versioning');
      const enable = await screen.findByRole('button', { name: t('versioning.enable') });
      await userEvent.click(enable);
      await waitFor(() => expect(enable).toBeDisabled());
      await userEvent.click(enable);
      expect(s3.putBucketVersioning).toHaveBeenCalledTimes(1);
    });

    it('suspends versioning after the confirmation', async () => {
      s3.getBucketVersioning.mockResolvedValue(ok({ status: 'Enabled' }));
      renderScreen('versioning');
      await userEvent.click(await screen.findByRole('button', { name: t('versioning.suspend') }));
      const dialog = await screen.findByRole('alertdialog');
      await userEvent.click(within(dialog).getByRole('button', { name: t('versioning.suspendConfirmLabel') }));
      await waitFor(() =>
        expect(s3.putBucketVersioning).toHaveBeenCalledWith({ accountId: 'acc', bucket: 'assets', enabled: false }),
      );
      expect(notify.success).toHaveBeenCalledWith(t('versioning.suspended'));
    });

    it('shows a loading line and no action while the status is being read', async () => {
      s3.getBucketVersioning.mockReturnValue(new Promise(() => {}));
      renderScreen('versioning');
      expect(await screen.findByRole('status')).toHaveTextContent(t('common.loading'));
      expect(screen.queryByRole('button', { name: t('versioning.enable') })).not.toBeInTheDocument();
    });

    it('shows the error and no action when the status cannot be read', async () => {
      s3.getBucketVersioning.mockResolvedValue(fail('AccessDenied', 'nope'));
      renderScreen('versioning');
      expect(await screen.findByRole('alert')).toHaveTextContent('AccessDenied: nope');
      expect(screen.queryByRole('button', { name: t('versioning.enable') })).not.toBeInTheDocument();
    });
  });

  describe('Object Lock', () => {
    it('seeds the form from the stored default and saves a change', async () => {
      renderScreen('objectLock');
      const period = await screen.findByRole('spinbutton', { name: t('objectLock.period') });
      expect(period).toHaveValue(30);
      await userEvent.click(screen.getByRole('radio', { name: t('objectLock.modeCompliance') }));
      await userEvent.click(screen.getByRole('radio', { name: t('objectLock.unitYears') }));
      await userEvent.click(screen.getByRole('button', { name: t('common.save') }));
      await waitFor(() =>
        expect(s3.putObjectLockConfig).toHaveBeenCalledWith({
          accountId: 'acc',
          bucket: 'assets',
          retention: { mode: 'COMPLIANCE', days: null, years: 30 },
        }),
      );
      expect(notify.success).toHaveBeenCalledWith(t('objectLock.saved'));
    });

    it('removes the default after the confirmation', async () => {
      renderScreen('objectLock');
      await userEvent.click(await screen.findByRole('button', { name: t('objectLock.removeDefault') }));
      const dialog = await screen.findByRole('alertdialog');
      await userEvent.click(within(dialog).getByRole('button', { name: t('objectLock.removeConfirmLabel') }));
      await waitFor(() =>
        expect(s3.putObjectLockConfig).toHaveBeenCalledWith({ accountId: 'acc', bucket: 'assets', retention: null }),
      );
      expect(notify.success).toHaveBeenCalledWith(t('objectLock.removed'));
    });

    it('shows the notice when Object Lock is not enabled', async () => {
      s3.getObjectLockConfig.mockResolvedValue(ok({ enabled: false, defaultRetention: null }));
      renderScreen('objectLock');
      expect(await screen.findByText(t('objectLock.notEnabled'))).toBeInTheDocument();
    });

    it('shows a loading line and no form while the config is being read', async () => {
      s3.getObjectLockConfig.mockReturnValue(new Promise(() => {}));
      renderScreen('objectLock');
      expect(await screen.findByRole('status')).toHaveTextContent(t('common.loading'));
      expect(screen.queryByRole('button', { name: t('common.save') })).not.toBeInTheDocument();
    });

    it('shows the error and no form when the config cannot be read', async () => {
      s3.getObjectLockConfig.mockResolvedValue(fail('AccessDenied', 'nope'));
      renderScreen('objectLock');
      expect(await screen.findByRole('alert')).toHaveTextContent('AccessDenied: nope');
      expect(screen.queryByRole('button', { name: t('common.save') })).not.toBeInTheDocument();
    });
  });
});
