import { applyTheme, initTheme } from '@noix-dev/brix-core';

export type AppearanceMode = 'system' | 'light' | 'dark';

export const APPEARANCE_KEY = 's3manager.appearance';

/** Applies and remembers the colour mode (toggles `dark` on <html>; 'system' follows the OS). */
export function applyMode(mode: AppearanceMode): void {
  applyTheme(mode, APPEARANCE_KEY);
}

/** Applies the remembered mode before first render; defaults to following the OS. */
export function bootMode(): void {
  initTheme(APPEARANCE_KEY, 'system');
}
