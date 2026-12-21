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
export interface SetModeCallbacks {
  onSuccess?(): void;
  onError?(error: Error): void;
}

export function useAppearance(): { mode: ThemePreference; setMode(mode: ThemePreference, callbacks?: SetModeCallbacks): void } {
  const { settings, save } = useSettings();
  const loaded = settings.data?.theme;

  // While settings load, bootMode's mirrored value stays applied (no flash, no overwrite).
  useEffect(() => {
    if (loaded === undefined) return;
    applyMode(loaded);
  }, [loaded]);

  return {
    mode: loaded ?? storedMode(),
    /** Applies the mode right away; if the write fails the previous mode is restored before `onError` runs. */
    setMode(mode, callbacks) {
      const previous = loaded ?? storedMode();
      applyMode(mode);
      save.mutate(
        { theme: mode },
        {
          onSuccess: () => callbacks?.onSuccess?.(),
          onError: (error) => {
            applyMode(previous);
            callbacks?.onError?.(error);
          },
        },
      );
    },
  };
}
