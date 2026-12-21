import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import i18n from '../i18n';
import { notify } from '../lib/notify';
import { humanErrorMessage } from '../lib/result';
import type { AppSettings } from '../../main/settings/appSettings';
import type { ThemePreference } from '@noix-dev/brix-core';
import { APPEARANCE_KEY, applyMode } from '../appearance';
import { useSettings } from '../hooks/useSettings';

function storedMode(): ThemePreference {
  try {
    const v = window.localStorage.getItem(APPEARANCE_KEY);
    return v === 'light' || v === 'dark' || v === 'system' ? v : 'system';
  } catch {
    return 'system';
  }
}

/** Settings DB theme drives the document mode; changing it writes back to settings. */
export function useAppearance(): { mode: ThemePreference; setMode(mode: ThemePreference): void } {
  const qc = useQueryClient();
  const { settings, save } = useSettings();
  const loaded = settings.data?.theme;

  // While settings load, bootMode's mirrored value stays applied (no flash, no overwrite).
  useEffect(() => {
    if (loaded === undefined) return;
    applyMode(loaded);
  }, [loaded]);

  return {
    mode: loaded ?? storedMode(),
    /**
     * Applies the mode right away. A failed write restores the stored mode and toasts; mutateAsync
     * (not per-mutate callbacks) so this still happens after the calling screen was left.
     */
    setMode(mode) {
      void (async () => {
        applyMode(mode);
        try {
          await save.mutateAsync({ theme: mode });
          notify.success(i18n.t('common.settingsSaved'));
        } catch (error) {
          applyMode(qc.getQueryData<AppSettings>(['settings'])?.theme ?? storedMode());
          notify.error(humanErrorMessage(error));
        }
      })();
    },
  };
}
