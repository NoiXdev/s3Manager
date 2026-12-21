import { useEffect } from 'react';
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
  const { settings, save } = useSettings();
  const loaded = settings.data?.theme;

  // While settings load, bootMode's mirrored value stays applied (no flash, no overwrite).
  useEffect(() => {
    if (loaded === undefined) return;
    applyMode(loaded);
  }, [loaded]);

  return {
    mode: loaded ?? storedMode(),
    setMode(mode) {
      applyMode(mode);
      save.mutate({ theme: mode });
    },
  };
}
