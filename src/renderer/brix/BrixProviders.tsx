import type { ReactNode } from 'react';
import { ToastHost, UiLabelsProvider, UiLanguageProvider } from '@noix-dev/brix-react';
import { brixLabels, type BrixLanguage } from './labels';

function toBrixLanguage(language: string): BrixLanguage {
  const base = language.toLowerCase().split('-')[0];
  return base === 'de' || base === 'fr' ? base : 'en';
}

export function BrixProviders({ language, children }: { language: string; children: ReactNode }) {
  return (
    <UiLanguageProvider language={language}>
      <UiLabelsProvider labels={brixLabels(toBrixLanguage(language))}>
        {children}
        <ToastHost />
      </UiLabelsProvider>
    </UiLanguageProvider>
  );
}
