import { createElement, useCallback, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ExportAccountsDialogView } from '../../views/accounts/ExportAccountsDialogView';
import { useExportAccounts } from '../../hooks/useAccountTransfer';
import { humanErrorMessage } from '../../lib/result';
import { notify } from '../../lib/notify';

/** The export dialog: `open(ids)` starts it. The password and the exported string are dropped when it closes. */
export function useAccountExport(): { open(ids: string[]): void; dialog: ReactNode } {
  const { t } = useTranslation();
  const exportAccounts = useExportAccounts();
  const [ids, setIds] = useState<string[] | null>(null);
  const [password, setPassword] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const { reset: forget } = exportAccounts;
  const session = useRef(0);
  const busy = useRef(false);

  const reset = useCallback((next: string[] | null) => {
    session.current += 1;
    busy.current = false;
    setIds(next);
    setPassword('');
    setResult(null);
    setGenerating(false);
    forget(); // the observer keeps the password and the exported string otherwise
  }, [forget]);
  const open = useCallback((accountIds: string[]) => reset(accountIds), [reset]);
  const close = useCallback(() => reset(null), [reset]);

  const onGenerate = async () => {
    if (busy.current || ids === null) return;
    busy.current = true;
    const mine = session.current;
    setGenerating(true);
    try {
      const blob = await exportAccounts.mutateAsync({ accountIds: ids, password: password || undefined });
      if (mine === session.current) setResult(blob);
      forget();
    } catch (error) {
      if (mine === session.current) notify.error(humanErrorMessage(error));
      forget();
    } finally {
      if (mine === session.current) {
        busy.current = false;
        setGenerating(false);
      }
    }
  };

  const onCopy = async () => {
    if (result === null) return;
    try {
      await navigator.clipboard.writeText(result);
      notify.success(t('transfer.copied'));
    } catch (error) {
      notify.fromError(t('transfer.copyFailed'), { message: error instanceof Error ? error.message : String(error) });
    }
  };

  const onDownload = async () => {
    if (result === null) return;
    try {
      const saved = await window.s3.saveTextFile({ defaultName: 's3manager-accounts.txt', contents: result });
      if (!saved.ok) notify.fromError(t('transfer.saveFailed'), saved.error);
    } catch (error) {
      notify.fromError(t('transfer.saveFailed'), { message: error instanceof Error ? error.message : String(error) });
    }
  };

  const dialog = createElement(ExportAccountsDialogView, {
    open: ids !== null,
    count: ids?.length ?? 0,
    password,
    onPasswordChange: setPassword,
    generating,
    result,
    onGenerate: () => void onGenerate(),
    onCopy: () => void onCopy(),
    onDownload: () => void onDownload(),
    onClose: close,
  });
  return { open, dialog };
}
