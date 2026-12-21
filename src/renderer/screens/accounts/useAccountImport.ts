import { createElement, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ImportAccountsDialogView } from '../../views/accounts/ImportAccountsDialogView';
import type { DuplicateMode, ImportPreviewRow } from '../../views/types';
import { useAccounts } from '../../hooks/useAccounts';
import { useImportAccounts, useImportPreview } from '../../hooks/useAccountTransfer';
import { errorCode, humanErrorMessage } from '../../lib/result';
import { notify } from '../../lib/notify';
import { toProviderKind } from './toAccountVM';
import type { ImportPreview } from '../../../main/accounts/accountTransfer';

const PREVIEW_DEBOUNCE_MS = 350;

// TransferError codes → their localized message keys.
const CODE_KEYS: Record<string, string> = {
  PasswordRequired: 'transfer.passwordRequired',
  IncorrectPassword: 'transfer.incorrectPassword',
  InvalidData: 'transfer.invalidData',
};

/** The import dialog: `open()` starts it. Pasted data and the password are dropped when it closes. */
export function useAccountImport(): { open(): void; dialog: ReactNode } {
  const { t } = useTranslation();
  const existing = useAccounts();
  const importAccounts = useImportAccounts();
  const { mutateAsync: previewAsync, reset: forgetPreview } = useImportPreview();
  const [isOpen, setIsOpen] = useState(false);
  const [blob, setBlob] = useState('');
  const [password, setPassword] = useState('');
  const [encrypted, setEncrypted] = useState(false);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreview['accounts']>(null);
  const [duplicateMode, setDuplicateMode] = useState<DuplicateMode>('skip');
  const [importing, setImporting] = useState(false);
  const { reset: forgetImport } = importAccounts;
  const session = useRef(0);
  const busy = useRef(false);

  const reset = useCallback((nextOpen: boolean) => {
    session.current += 1;
    busy.current = false;
    setIsOpen(nextOpen);
    setBlob('');
    setPassword('');
    setEncrypted(false);
    setChecking(false);
    setMessage(null);
    setPreview(null);
    setDuplicateMode('skip');
    setImporting(false);
    forgetPreview(); // the observers keep the pasted data and password otherwise
    forgetImport();
  }, [forgetPreview, forgetImport]);
  const open = useCallback(() => reset(true), [reset]);
  const close = useCallback(() => reset(false), [reset]);

  const failureText = useCallback(
    (error: unknown) => {
      const key = CODE_KEYS[errorCode(error) ?? ''];
      return key ? t(key) : humanErrorMessage(error);
    },
    [t],
  );

  // Debounced preview whenever the pasted data or the password changes; only the latest request may land.
  useEffect(() => {
    if (!isOpen) return;
    setMessage(null);
    if (blob.trim() === '') {
      setPreview(null);
      setEncrypted(false);
      setChecking(false);
      return;
    }
    setChecking(true);
    let current = true;
    const handle = setTimeout(() => {
      previewAsync({ blob, password: password || undefined })
        .then((data) => {
          if (!current) return;
          setEncrypted(data.encrypted);
          setPreview(data.accounts);
        })
        .catch((error: unknown) => {
          if (!current) return;
          const code = errorCode(error);
          if (code === 'IncorrectPassword' || code === 'PasswordRequired') setEncrypted(true);
          else if (code === 'InvalidData') setEncrypted(false);
          setPreview(null);
          setMessage(failureText(error));
        })
        .finally(() => {
          forgetPreview();
          if (current) setChecking(false);
        });
    }, PREVIEW_DEBOUNCE_MS);
    return () => {
      current = false;
      clearTimeout(handle);
    };
  }, [isOpen, blob, password, previewAsync, forgetPreview, failureText]);

  const rows = useMemo<ImportPreviewRow[] | null>(() => {
    if (preview === null) return null;
    const labels = new Set((existing.data ?? []).map((a) => a.label));
    return preview.map((a) => ({ label: a.label, provider: toProviderKind(a.provider), exists: labels.has(a.label) }));
  }, [preview, existing.data]);

  const onLoadFile = async () => {
    const mine = session.current;
    try {
      const file = await window.s3.openTextFile();
      if (mine !== session.current) return;
      if (!file.ok) notify.fromError(t('transfer.loadFailed'), file.error);
      else if (file.data !== null) setBlob(file.data);
    } catch (error) {
      if (mine === session.current) {
        notify.fromError(t('transfer.loadFailed'), { message: error instanceof Error ? error.message : String(error) });
      }
    }
  };

  const onImport = async () => {
    if (busy.current || rows === null) return;
    busy.current = true;
    const mine = session.current;
    setImporting(true);
    setMessage(null);
    try {
      const created = await importAccounts.mutateAsync({
        blob,
        password: password || undefined,
        onDuplicate: rows.some((row) => row.exists) ? duplicateMode : 'copy',
      });
      notify.success(t('transfer.imported', { count: created.length }));
      if (mine === session.current) close();
    } catch (error) {
      if (mine === session.current) {
        busy.current = false;
        setImporting(false);
        setMessage(failureText(error));
      }
    } finally {
      forgetImport();
    }
  };

  const dialog = createElement(ImportAccountsDialogView, {
    open: isOpen,
    blob,
    onBlobChange: setBlob,
    onLoadFile: () => void onLoadFile(),
    encrypted,
    password,
    onPasswordChange: setPassword,
    checking,
    previewError: message,
    preview: rows,
    duplicateMode,
    onDuplicateModeChange: setDuplicateMode,
    importing,
    onImport: () => void onImport(),
    onClose: close,
  });
  return { open, dialog };
}
