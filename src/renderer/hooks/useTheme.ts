import { useEffect } from 'react';
import type { ThemePreference } from '../../main/settings/appSettings';
import { applyMode } from '../appearance';

/**
 * Applies the theme preference to the document by toggling the `dark` class on
 * <html> (via brix-core). 'system' (or undefined) follows the OS live.
 */
export function useTheme(preference: ThemePreference | undefined): void {
  useEffect(() => {
    const pref = preference ?? 'system';
    // brix-core owns the `dark` class; for 'system' it resolves from the OS and keeps following it.
    applyMode(pref);
  }, [preference]);
}
