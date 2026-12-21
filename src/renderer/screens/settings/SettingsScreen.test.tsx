import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from '../../i18n';
import { BrixProviders } from '../../brix/BrixProviders';
import '../../views/accounts/testSupport';

vi.mock('../../lib/notify', () => ({
  notify: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), fromError: vi.fn() },
}));
const setMode = vi.fn();
vi.mock('../useAppearance', () => ({ useAppearance: () => ({ mode: 'system', setMode }) }));
vi.mock('./licenses.generated.json', () => ({
  default: [
    { name: 'react', version: '19.2.0', license: 'MIT', repository: 'https://github.com/facebook/react' },
    { name: '@aws-sdk/client-s3', version: '3.500.0', license: 'Apache-2.0', repository: null },
    { name: 'zod', version: '4.0.0', license: 'MIT', repository: null },
  ],
}));
import { notify } from '../../lib/notify';
import { SettingsScreen } from './SettingsScreen';

const t = (key: string, opts: Record<string, unknown> = {}): string => i18n.t(key, opts);

const installer = { name: 'app-2.0.0-arm64.dmg', downloadUrl: 'https://github.com/o/r/app.dmg', size: 10 };
const found = (over: object = {}) => ({
  ok: true,
  data: { currentVersion: '1.0.0', latestVersion: '2.0.0', updateAvailable: true, releaseUrl: 'https://example/r', installer: null, ...over },
});

type S3 = Record<string, ReturnType<typeof vi.fn>>;
let s3: S3;

function stub(settings: object = {}) {
  s3 = {
    getSettings: vi.fn().mockResolvedValue({ ok: true, data: { presignExpirySeconds: 3600, autoCheckUpdates: true, language: 'system', theme: 'system', ...settings } }),
    setSettings: vi.fn().mockResolvedValue({ ok: true, data: {} }),
    getAppInfo: vi.fn().mockResolvedValue({ ok: true, data: { version: '1.2.3', encryptionAvailable: true, accountCount: 2 } }),
    openExternal: vi.fn().mockResolvedValue({ ok: true, data: true }),
    checkForUpdate: vi.fn().mockResolvedValue(found()),
    downloadUpdate: vi.fn().mockResolvedValue({ ok: true, data: { path: '/d/app.dmg' } }),
  };
  (window as unknown as { s3: unknown }).s3 = s3;
}

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <BrixProviders language="en">
        <SettingsScreen />
      </BrixProviders>
    </QueryClientProvider>,
  );
}

async function ready() {
  const utils = mount();
  await screen.findByRole('button', { name: t('settings.checkUpdates') });
  return utils;
}

const checkButton = () => screen.getByRole('button', { name: t('settings.checkUpdates') });

beforeEach(() => {
  vi.clearAllMocks();
  stub();
});

describe('SettingsScreen loading', () => {
  it('shows loading until settings and app info have been read, with no controls to change', async () => {
    s3.getSettings.mockReturnValue(new Promise(() => {}));
    mount();
    expect(screen.getByRole('status')).toHaveTextContent(t('common.loading'));
    expect(screen.queryByRole('button', { name: t('settings.checkUpdates') })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('shows the error when the settings cannot be read', async () => {
    s3.getSettings.mockResolvedValue({ ok: false, error: { code: 'IO', message: 'corrupt settings' } });
    mount();
    expect(await screen.findByRole('alert')).toHaveTextContent('corrupt settings');
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('shows the error when the app info cannot be read', async () => {
    s3.getAppInfo.mockResolvedValue({ ok: false, error: { code: 'IO', message: 'no info' } });
    mount();
    expect(await screen.findByRole('alert')).toHaveTextContent('no info');
    expect(screen.queryByRole('button', { name: t('settings.checkUpdates') })).not.toBeInTheDocument();
  });
});

describe('SettingsScreen preferences', () => {
  it('shows the saved values and the about info', async () => {
    stub({ language: 'de', presignExpirySeconds: 604800 });
    await ready();
    expect(screen.getByRole('combobox', { name: t('settings.language') })).toHaveTextContent('Deutsch');
    expect(screen.getByRole('combobox', { name: t('settings.defaultLinkExpiry') })).toHaveTextContent(t('settings.expiry7d'));
    expect(screen.getByRole('switch', { name: t('settings.autoCheck') })).toBeChecked();
    expect(screen.getByText('1.2.3')).toBeInTheDocument();
    expect(screen.getByText(t('settings.encryptionEnabled'))).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('hands a mode change to useAppearance', async () => {
    await ready();
    await userEvent.click(screen.getByTestId('appearance-mode-dark'));
    expect(setMode).toHaveBeenCalledWith('dark', expect.any(Object));
  });

  it('saves the language, the link expiry and the auto-check switch', async () => {
    await ready();
    await userEvent.click(screen.getByRole('combobox', { name: t('settings.language') }));
    await userEvent.click(await screen.findByRole('option', { name: 'Deutsch' }));
    await waitFor(() => expect(s3.setSettings).toHaveBeenCalledWith({ language: 'de' }));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith(t('common.settingsSaved')));

    await userEvent.click(screen.getByRole('combobox', { name: t('settings.defaultLinkExpiry') }));
    await userEvent.click(await screen.findByRole('option', { name: t('settings.expiry24h') }));
    await waitFor(() => expect(s3.setSettings).toHaveBeenCalledWith({ presignExpirySeconds: 86400 }));

    await userEvent.click(screen.getByRole('switch', { name: t('settings.autoCheck') }));
    await waitFor(() => expect(s3.setSettings).toHaveBeenCalledWith({ autoCheckUpdates: false }));
  });

  it('toasts a failed write and keeps showing the saved value', async () => {
    await ready();
    s3.setSettings.mockResolvedValue({ ok: false, error: { code: 'IO', message: 'disk full' } });
    await userEvent.click(screen.getByRole('switch', { name: t('settings.autoCheck') }));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith('disk full'));
    expect(screen.getByRole('switch', { name: t('settings.autoCheck') })).toBeChecked();

    await userEvent.click(screen.getByRole('combobox', { name: t('settings.language') }));
    await userEvent.click(await screen.findByRole('option', { name: 'Deutsch' }));
    await waitFor(() => expect(notify.error).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('combobox', { name: t('settings.language') })).toHaveTextContent(t('settings.languageSystem'));
    expect(notify.success).not.toHaveBeenCalled();
  });

  it('toasts when a mode change cannot be saved, and confirms one that was', async () => {
    await ready();
    await userEvent.click(screen.getByTestId('appearance-mode-light'));
    const { onError, onSuccess } = setMode.mock.calls[0][1] as { onError(e: Error): void; onSuccess(): void };
    onSuccess();
    expect(notify.success).toHaveBeenCalledWith(t('common.settingsSaved'));
    onError(new Error('IO: disk full'));
    expect(notify.error).toHaveBeenCalledWith('disk full');
  });
});

describe('SettingsScreen updates', () => {
  it('goes from checking to up to date, and disables the check meanwhile', async () => {
    let resolve: (v: unknown) => void = () => {};
    s3.checkForUpdate.mockReturnValue(new Promise((r) => (resolve = r)));
    await ready();
    await userEvent.click(checkButton());
    expect(await screen.findByText(t('settings.checkingUpdates'))).toBeInTheDocument();
    expect(checkButton()).toBeDisabled();
    await userEvent.click(checkButton());
    expect(s3.checkForUpdate).toHaveBeenCalledTimes(1);
    resolve(found({ updateAvailable: false }));
    expect(await screen.findByText(t('settings.upToDate'))).toBeInTheDocument();
    expect(checkButton()).toBeEnabled();
  });

  it('shows a failed check', async () => {
    s3.checkForUpdate.mockResolvedValue({ ok: false, error: { code: 'UpdateCheckFailed', message: 'offline' } });
    await ready();
    await userEvent.click(checkButton());
    expect(await screen.findByText(t('settings.updateCheckFailed'))).toBeInTheDocument();
  });

  it('offers only the release page when the release has no installer for this install', async () => {
    await ready();
    await userEvent.click(checkButton());
    expect(await screen.findByText(t('settings.updateAvailable', { version: '2.0.0' }))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('settings.updateInstall') })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t('settings.updateDownload') }));
    expect(s3.openExternal).toHaveBeenCalledWith('https://example/r');
  });

  it('downloads the installer once, then reports that it opened', async () => {
    let resolve: (v: unknown) => void = () => {};
    s3.checkForUpdate.mockResolvedValue(found({ installer }));
    s3.downloadUpdate.mockReturnValue(new Promise((r) => (resolve = r)));
    await ready();
    await userEvent.click(checkButton());
    await userEvent.click(await screen.findByRole('button', { name: t('settings.updateInstall') }));
    expect(s3.downloadUpdate).toHaveBeenCalledWith({ url: installer.downloadUrl, fileName: installer.name });
    expect(await screen.findByRole('progressbar', { name: t('settings.updateDownloading') })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('settings.updateInstall') })).not.toBeInTheDocument();
    expect(checkButton()).toBeDisabled();
    expect(s3.downloadUpdate).toHaveBeenCalledTimes(1);
    resolve({ ok: true, data: { path: '/d/app.dmg' } });
    expect(await screen.findByText(t('settings.updateInstallerOpened'))).toBeInTheDocument();
  });

  it('shows a failed download with the release page as the way out, and a new check starts clean', async () => {
    s3.checkForUpdate.mockResolvedValue(found({ installer }));
    s3.downloadUpdate.mockResolvedValue({ ok: false, error: { code: 'DownloadFailed', message: 'net' } });
    await ready();
    await userEvent.click(checkButton());
    await userEvent.click(await screen.findByRole('button', { name: t('settings.updateInstall') }));
    expect(await screen.findByText(t('settings.updateInstallFailed'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t('settings.updateDownload') }));
    expect(s3.openExternal).toHaveBeenCalledWith('https://example/r');
    await userEvent.click(checkButton());
    await waitFor(() => expect(screen.queryByText(t('settings.updateInstallFailed'))).not.toBeInTheDocument());
    expect(await screen.findByRole('button', { name: t('settings.updateInstall') })).toBeInTheDocument();
  });

  it('records the time of a finished check', async () => {
    await ready();
    await userEvent.click(checkButton());
    await waitFor(() => expect(s3.setSettings).toHaveBeenCalledWith({ lastUpdateCheckAt: expect.any(Number) }));
  });

  it('does not toast when a check finishes after the screen was left', async () => {
    let resolve: (v: unknown) => void = () => {};
    s3.checkForUpdate.mockReturnValue(new Promise((r) => (resolve = r)));
    const { unmount } = await ready();
    await userEvent.click(checkButton());
    unmount();
    resolve(found({ installer }));
    await new Promise((r) => setTimeout(r, 20));
    expect(notify.success).not.toHaveBeenCalled();
    expect(notify.error).not.toHaveBeenCalled();
    expect(notify.warning).not.toHaveBeenCalled();
    expect(notify.fromError).not.toHaveBeenCalled();
  });
});

describe('SettingsScreen licences', () => {
  it('lists the packages and filters them by name', async () => {
    await ready();
    const table = screen.getByRole('table', { name: t('settings.licenses') });
    expect(within(table).getByText('react')).toBeInTheDocument();
    expect(within(table).getByText('zod')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('searchbox', { name: t('settings.filterPackages') }), 'AWS');
    expect(within(table).queryByText('react')).not.toBeInTheDocument();
    expect(within(table).getByText('@aws-sdk/client-s3')).toBeInTheDocument();
    await userEvent.clear(screen.getByRole('searchbox', { name: t('settings.filterPackages') }));
    await userEvent.type(screen.getByRole('searchbox', { name: t('settings.filterPackages') }), 'nothing-like-it');
    expect(await screen.findByText(t('settings.noPackagesMatch'))).toBeInTheDocument();
  });

  it('opens a package repository, and shows a package without one as plain text', async () => {
    await ready();
    await userEvent.click(screen.getByRole('button', { name: 'react' }));
    expect(s3.openExternal).toHaveBeenCalledWith('https://github.com/facebook/react');
    expect(screen.queryByRole('button', { name: 'zod' })).not.toBeInTheDocument();
  });
});
