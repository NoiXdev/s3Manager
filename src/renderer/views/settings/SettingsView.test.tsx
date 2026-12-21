import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from '../../i18n';
import { BrixProviders } from '../../brix/BrixProviders';
import '../accounts/testSupport';
import { SettingsView, type SettingsViewProps } from './SettingsView';

const t = (key: string, opts: Record<string, unknown> = {}): string => i18n.t(key, opts);

const LICENSES = [
  { name: '@scope/Alpha-Lib', version: '1.2.0', license: 'MIT' },
  { name: 'beta', version: '2.0.1', license: 'Apache-2.0' },
  { name: 'gamma-tool', version: '0.9.0', license: 'ISC' },
];

function setup(over: Partial<SettingsViewProps> = {}) {
  const props: SettingsViewProps = {
    mode: 'system',
    onModeChange: vi.fn(),
    language: 'system',
    onLanguageChange: vi.fn(),
    linkExpiry: 3600,
    onLinkExpiryChange: vi.fn(),
    autoCheck: true,
    onAutoCheckChange: vi.fn(),
    version: '1.4.2',
    encryption: true,
    accountCount: 3,
    update: { state: 'idle' },
    onCheckUpdate: vi.fn(),
    onInstallUpdate: vi.fn(),
    onOpenRelease: vi.fn(),
    licenses: LICENSES,
    ...over,
  };
  const utils = render(
    <BrixProviders language="en">
      <SettingsView {...props} />
    </BrixProviders>,
  );
  return { props, ...utils };
}

describe('SettingsView appearance', () => {
  it('shows the appearance help as the card description', () => {
    setup();
    const heading = screen.getByRole('heading', { name: t('settings.appearance') });
    expect(heading.nextElementSibling?.textContent).toBe(t('settings.appearanceHelp'));
  });

  it('offers only the colour mode: no theme and no density choice', () => {
    setup();
    expect(screen.getByTestId('appearance-mode')).toBeInTheDocument();
    expect(screen.queryByTestId('appearance-theme')).not.toBeInTheDocument();
    expect(screen.queryByTestId('appearance-density')).not.toBeInTheDocument();
    expect(screen.queryByTestId('appearance-page-density')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('appearance-mode')).getAllByRole('radio')).toHaveLength(3);
  });

  it('is controlled: shows the given mode and reports a pick', async () => {
    const { props } = setup({ mode: 'dark' });
    expect(screen.getByTestId('appearance-mode-dark')).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByTestId('appearance-mode-light'));
    expect(props.onModeChange).toHaveBeenCalledWith('light');
    expect(screen.getByTestId('appearance-mode-dark')).toHaveAttribute('aria-checked', 'true');
  });

  it('shows the help texts as descriptions', () => {
    setup();
    for (const key of ['appearanceHelp', 'languageHelp', 'linkExpiryHelp', 'autoCheckHelp']) {
      expect(screen.getByText(t(`settings.${key}`))).toBeInTheDocument();
    }
  });
});

describe('SettingsView preferences', () => {
  it('lists system plus the six locales by their native names and reports a pick', async () => {
    const { props } = setup();
    await userEvent.click(screen.getByRole('combobox', { name: t('settings.language') }));
    const names = (await screen.findAllByRole('option')).map((o) => o.textContent);
    expect(names).toEqual([t('settings.languageSystem'), 'English', 'Deutsch', 'Français', 'Polski', 'Nederlands', 'Română']);
    await userEvent.click(screen.getByRole('option', { name: 'Polski' }));
    expect(props.onLanguageChange).toHaveBeenCalledWith('pl');
  });

  it('offers the three link expiries and reports the pick in seconds', async () => {
    const { props } = setup({ linkExpiry: 86400 });
    const trigger = screen.getByRole('combobox', { name: t('settings.defaultLinkExpiry') });
    expect(trigger).toHaveTextContent(t('settings.expiry24h'));
    await userEvent.click(trigger);
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual([
      t('settings.expiry1h'),
      t('settings.expiry24h'),
      t('settings.expiry7d'),
    ]);
    await userEvent.click(screen.getByRole('option', { name: t('settings.expiry7d') }));
    expect(props.onLinkExpiryChange).toHaveBeenCalledWith(604800);
  });

  it('toggles the automatic update check', async () => {
    const { props } = setup({ autoCheck: true });
    const sw = screen.getByRole('switch', { name: t('settings.autoCheck') });
    expect(sw).toBeChecked();
    await userEvent.click(sw);
    expect(props.onAutoCheckChange).toHaveBeenCalledWith(false);
  });
});

describe('SettingsView about', () => {
  it('shows version, encryption and account count', () => {
    setup();
    expect(screen.getByRole('heading', { name: t('settings.about') })).toBeInTheDocument();
    expect(screen.getByText('1.4.2')).toBeInTheDocument();
    expect(screen.getByText(t('settings.encryptionEnabled'))).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('says when encryption is unavailable', () => {
    setup({ encryption: false });
    expect(screen.getByText(t('settings.encryptionUnavailable'))).toBeInTheDocument();
  });
});

describe('SettingsView updates', () => {
  it('idle: offers the check and shows no status', async () => {
    const { props } = setup();
    await userEvent.click(screen.getByRole('button', { name: t('settings.checkUpdates') }));
    expect(props.onCheckUpdate).toHaveBeenCalledOnce();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('checking: shows the message and disables the check', () => {
    setup({ update: { state: 'checking' } });
    expect(screen.getByText(t('settings.checkingUpdates'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('settings.checkUpdates') })).toBeDisabled();
  });

  it('upToDate shows the up-to-date message', () => {
    setup({ update: { state: 'upToDate' } });
    expect(screen.getByText(t('settings.upToDate'))).toBeInTheDocument();
  });

  it('checkFailed shows a danger callout', () => {
    setup({ update: { state: 'checkFailed' } });
    expect(screen.getByText(t('settings.updateCheckFailed'))).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(t('settings.updateCheckFailed'));
  });

  it('available with an installer: shows the version, Install and the release page', async () => {
    const { props } = setup({ update: { state: 'available', version: '1.5.0', hasInstaller: true } });
    expect(screen.getByText(t('settings.updateAvailable', { version: '1.5.0' }))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t('settings.updateInstall') }));
    expect(props.onInstallUpdate).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: t('settings.updateDownload') }));
    expect(props.onOpenRelease).toHaveBeenCalledOnce();
  });

  it('available without an installer: only the release page button', () => {
    setup({ update: { state: 'available', version: '1.5.0', hasInstaller: false } });
    expect(screen.queryByRole('button', { name: t('settings.updateInstall') })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('settings.updateDownload') })).toBeInTheDocument();
  });

  it('downloading: shows an indeterminate progress bar and disables the check', () => {
    setup({ update: { state: 'downloading', version: '1.5.0', hasInstaller: true } });
    const bar = screen.getByRole('progressbar');
    expect(bar).not.toHaveAttribute('aria-valuenow');
    expect(screen.getAllByText(t('settings.updateDownloading')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: t('settings.checkUpdates') })).toBeDisabled();
  });

  it('installerOpened shows the follow-the-steps message', () => {
    setup({ update: { state: 'installerOpened', version: '1.5.0' } });
    expect(screen.getByText(t('settings.updateInstallerOpened'))).toBeInTheDocument();
  });

  it('failed shows the failure and still offers the release page', async () => {
    const { props } = setup({ update: { state: 'failed', version: '1.5.0', hasInstaller: true } });
    expect(screen.getByText(t('settings.updateInstallFailed'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t('settings.updateDownload') }));
    expect(props.onOpenRelease).toHaveBeenCalledOnce();
  });
});

describe('SettingsView licenses', () => {
  it('lists the packages and filters by name, ignoring case', async () => {
    setup();
    const table = screen.getByRole('table', { name: t('settings.licenses') });
    expect(within(table).getByText('@scope/Alpha-Lib')).toBeInTheDocument();
    expect(within(table).getByText('beta')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('searchbox', { name: t('settings.filterPackages') }), 'ALPHA');
    expect(await within(table).findByText('@scope/Alpha-Lib')).toBeInTheDocument();
    expect(within(table).queryByText('beta')).not.toBeInTheDocument();
    expect(within(table).queryByText('gamma-tool')).not.toBeInTheDocument();
  });

  it('does not match on the licence text', async () => {
    setup();
    await userEvent.type(screen.getByRole('searchbox', { name: t('settings.filterPackages') }), 'MIT');
    expect(await screen.findByText(t('settings.noPackagesMatch'))).toBeInTheDocument();
  });

  it('says so when nothing matches', async () => {
    setup();
    await userEvent.type(screen.getByRole('searchbox', { name: t('settings.filterPackages') }), 'zzz');
    expect(await screen.findByText(t('settings.noPackagesMatch'))).toBeInTheDocument();
    expect(screen.queryByText('beta')).not.toBeInTheDocument();
  });
});
