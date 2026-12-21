import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { TabState } from '../ObjectDetailView';

/** Shows a tab's content once its data was read; until then (or after a failed read) a line instead. */
export function TabGate({ status, children }: { status: TabState; children: ReactNode }) {
  const { t } = useTranslation();
  if (status.state === 'ready') return <>{children}</>;
  if (status.state === 'loading') {
    return (
      <p role="status" className="text-muted-foreground pt-3 text-sm">
        {t('common.loading')}
      </p>
    );
  }
  return (
    <p role="alert" className="text-destructive pt-3 text-sm break-words">
      {status.message ?? t('files.metadata.unavailable')}
    </p>
  );
}
