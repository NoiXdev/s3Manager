import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BrixProviders } from './brix/BrixProviders';
import { TasksProvider } from './tasks/TasksProvider';

/** App-wide providers; re-renders Brix with the current i18n language. Needs a QueryClient above it. */
export function AppProviders({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  return (
    <BrixProviders language={i18n.language}>
      <TasksProvider>{children}</TasksProvider>
    </BrixProviders>
  );
}
