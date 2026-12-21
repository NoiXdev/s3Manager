import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BrixProviders } from './brix/BrixProviders';

/** App-wide providers; re-renders Brix with the current i18n language. */
export function AppProviders({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  return <BrixProviders language={i18n.language}>{children}</BrixProviders>;
}
