import { useTranslation } from 'react-i18next';
import { PageHeader } from '@noix-dev/brix-react';
import type { ThemePreference } from '@noix-dev/brix-core';
import type { AppSettings } from '../../../main/settings/appSettings';
import { useSettings } from '../../hooks/useSettings';
import { humanErrorMessage } from '../../lib/result';
import { notify } from '../../lib/notify';
import { TabGate } from '../../views/shared/TabGate';
import { SettingsView, type LanguagePreference, type LicenseVM, type LinkExpiry } from '../../views/settings/SettingsView';
import { useAppearance } from '../useAppearance';
import licensesData from './licenses.generated.json';
import { useUpdateFlow } from './useUpdateFlow';

const LICENSES = licensesData as unknown as LicenseVM[];

/** Preferences, update check and about info over the settings store and the main process. */
export function SettingsScreen() {
  const { t } = useTranslation();
  const { settings, info, save } = useSettings();
  const appearance = useAppearance();
  const updates = useUpdateFlow();

  if (settings.isPending || settings.isError || info.isPending || info.isError) {
    const failure = settings.isError ? settings.error : info.isError ? info.error : null;
    return (
      <div className="flex h-full min-h-0 flex-col">
        <PageHeader title={t('settings.title')} />
        <div className="px-6">
          <TabGate status={failure ? { state: 'error', message: humanErrorMessage(failure) } : { state: 'loading' }}>
            {null}
          </TabGate>
        </div>
      </div>
    );
  }

  // The controls show what is stored: a failed write changes nothing on screen, it is reported.
  const write = async (patch: Partial<AppSettings>) => {
    try {
      await save.mutateAsync(patch);
      notify.success(t('common.settingsSaved'));
    } catch (error) {
      notify.error(humanErrorMessage(error));
    }
  };

  return (
    <SettingsView
      mode={appearance.mode as ThemePreference}
      onModeChange={(mode) =>
        appearance.setMode(mode, {
          onSuccess: () => notify.success(t('common.settingsSaved')),
          onError: (error) => notify.error(humanErrorMessage(error)),
        })
      }
      language={settings.data.language ?? 'system'}
      onLanguageChange={(language: LanguagePreference) => void write({ language })}
      linkExpiry={settings.data.presignExpirySeconds as LinkExpiry}
      onLinkExpiryChange={(presignExpirySeconds) => void write({ presignExpirySeconds })}
      autoCheck={settings.data.autoCheckUpdates ?? true}
      onAutoCheckChange={(autoCheckUpdates) => void write({ autoCheckUpdates })}
      version={info.data.version}
      encryption={info.data.encryptionAvailable}
      accountCount={info.data.accountCount}
      update={updates.update}
      onCheckUpdate={updates.checkUpdate}
      onInstallUpdate={updates.installUpdate}
      onOpenRelease={updates.openRelease}
      licenses={LICENSES}
      onOpenLink={(url) => void window.s3.openExternal(url)}
    />
  );
}
