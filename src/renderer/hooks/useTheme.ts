import { useEffect } from 'react';
import type { ThemePreference } from '../../main/settings/appSettings';
import { applyMode } from '../appearance';

/**
 * Applies the theme preference to the document by toggling the `dark` class on
 * <html> (via brix-core). 'system' follows the OS live; undefined (settings loading) changes nothing.
 */
export function useTheme(preference: ThemePreference | undefined): void {
  useEffect(() => {
    // Settings not loaded yet: keep what bootMode applied from the stored mirror, so a
    // stored 'dark' neither flashes light nor gets overwritten with 'system'.
    if (preference === undefined) return;
    // brix-core owns the `dark` class and keeps following the OS for 'system' until another
    // mode is applied, so there is deliberately no unsubscribe on unmount.
    applyMode(preference);
  }, [preference]);
}
