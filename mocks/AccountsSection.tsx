import { useCallback, useEffect, useRef, useState } from 'react';
import { AccountDialogView, type AccountFormValue, type TestState } from '../src/renderer/views/accounts/AccountDialogView';
import { AccountsView } from '../src/renderer/views/accounts/AccountsView';
import { ExportAccountsDialogView } from '../src/renderer/views/accounts/ExportAccountsDialogView';
import {
  ImportAccountsDialogView,
  type DuplicateMode,
  type ImportPreviewRow,
} from '../src/renderer/views/accounts/ImportAccountsDialogView';
import type { AccountVM } from '../src/renderer/views/types';
import { accounts as fixtureAccounts } from './fixtures';
import type { SectionProps } from './placeholders';

const TEST_MS = 900;
const EXPORT_MS = 700;
const CHECK_MS = 500;
const IMPORT_MS = 700;

const SAMPLE_IMPORTS: { label: string; provider: AccountVM['provider'] }[] = [
  { label: 'Backup Wasabi', provider: 'custom' },
  { label: 'Hetzner Storage', provider: 'hetzner' },
  { label: 'Local MinIO', provider: 'custom' },
];

type Editing = { kind: 'add' } | { kind: 'edit'; id: string } | null;

/** A URL-opened edit shows the custom-provider account, the one with every field. */
const BOOT_EDIT_ID = fixtureAccounts.find((a) => a.provider === 'custom')?.id ?? fixtureAccounts[0].id;
/** A URL-opened import starts from a pasted export, so its preview shows. */
const BOOT_IMPORT_BLOB = 'plain:eyJ2IjoxLCJhY2NvdW50cyI6W119';

/** Accounts list with the add/edit, export and import flows faked by timers; the dialogs own nothing but their drafts. */
export function AccountsSection({ mockState, boot }: SectionProps) {
  const [accounts, setAccounts] = useState<AccountVM[]>(fixtureAccounts);
  const [editing, setEditing] = useState<Editing>(() =>
    boot?.accountsDialog === 'add'
      ? { kind: 'add' }
      : boot?.accountsDialog === 'edit'
        ? { kind: 'edit', id: BOOT_EDIT_ID }
        : null,
  );
  const [testState, setTestState] = useState<TestState>('idle');

  const [exportIds, setExportIds] = useState<string[] | null>(() =>
    boot?.accountsDialog === 'export' ? fixtureAccounts.map((a) => a.id) : null,
  );
  const [exportPassword, setExportPassword] = useState('');
  const [generating, setGenerating] = useState(false);
  const [exportResult, setExportResult] = useState<string | null>(null);

  const [importing, setImporting] = useState(boot?.accountsDialog === 'import');
  const [blob, setBlob] = useState(boot?.accountsDialog === 'import' ? BOOT_IMPORT_BLOB : '');
  const [importPassword, setImportPassword] = useState('');
  const [checking, setChecking] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreviewRow[] | null>(null);
  const [duplicateMode, setDuplicateMode] = useState<DuplicateMode>('skip');
  const [doingImport, setDoingImport] = useState(false);

  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const later = useCallback((ms: number, fn: () => void) => {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      fn();
    }, ms);
    timers.current.add(timer);
    return timer;
  }, []);
  useEffect(() => {
    const live = timers.current;
    return () => live.forEach(clearTimeout);
  }, []);

  const shown = mockState === 'empty' ? [] : accounts;
  const encrypted = blob.trim().startsWith('enc:');

  // Debounced preview: "enc:" needs a password, "bad" is invalid, anything else previews the sample accounts.
  useEffect(() => {
    if (blob.trim() === '' || (encrypted && importPassword === '')) {
      setChecking(false);
      setPreviewError(null);
      setPreview(null);
      return;
    }
    setChecking(true);
    const timer = setTimeout(() => {
      setChecking(false);
      if (blob.trim() === 'bad') {
        setPreview(null);
        setPreviewError('This does not look like a valid account export.');
        return;
      }
      setPreviewError(null);
      setPreview(
        SAMPLE_IMPORTS.map((row) => ({ ...row, exists: accounts.some((account) => account.label === row.label) })),
      );
    }, CHECK_MS);
    return () => clearTimeout(timer);
  }, [blob, importPassword, encrypted, accounts]);

  const editedAccount = editing?.kind === 'edit' ? accounts.find((a) => a.id === editing.id) : undefined;

  const test = (value: AccountFormValue) => {
    setTestState('testing');
    later(TEST_MS, () =>
      setTestState(value.endpoint?.includes('bad') ? { error: 'Could not reach the endpoint: connection refused' } : 'ok'),
    );
  };
  const save = (value: AccountFormValue) => {
    const next: AccountVM = {
      id: editedAccount?.id ?? `acc-${Date.now()}`,
      label: value.label,
      provider: value.provider,
      region: value.region,
      ...(value.endpoint ? { endpoint: value.endpoint } : {}),
    };
    setAccounts((prev) => (editedAccount ? prev.map((a) => (a.id === next.id ? next : a)) : [...prev, next]));
    setEditing(null);
  };
  const generate = () => {
    setGenerating(true);
    later(EXPORT_MS, () => {
      setGenerating(false);
      setExportResult(`${exportPassword ? 'enc' : 'plain'}:eyJ2IjoxLCJhY2NvdW50cyI6W3sibGFiZWwiOiJNb2NrIn1dfQ==`);
    });
  };
  const closeExport = () => {
    setExportIds(null);
    setExportPassword('');
    setExportResult(null);
    setGenerating(false);
  };
  const closeImport = () => {
    setImporting(false);
    setBlob('');
    setImportPassword('');
    setPreview(null);
    setPreviewError(null);
    setChecking(false);
    setDuplicateMode('skip');
    setDoingImport(false);
  };
  const runImport = () => {
    setDoingImport(true);
    later(IMPORT_MS, () => {
      setAccounts((prev) => {
        const added = (preview ?? []).filter((row) => !row.exists || duplicateMode !== 'skip');
        const kept = duplicateMode === 'replace' ? prev.filter((a) => !added.some((row) => row.exists && row.label === a.label)) : prev;
        return [
          ...kept,
          ...added.map((row, i) => ({
            id: `acc-import-${Date.now()}-${i}`,
            label: row.exists && duplicateMode === 'copy' ? `${row.label} (copy)` : row.label,
            provider: row.provider,
            region: 'us-east-1',
          })),
        ];
      });
      closeImport();
    });
  };

  return (
    <>
      <AccountsView
        accounts={shown}
        onAdd={() => {
          setTestState('idle');
          setEditing({ kind: 'add' });
        }}
        onEdit={(id) => {
          setTestState('idle');
          setEditing({ kind: 'edit', id });
        }}
        onRemove={(id) => setAccounts((prev) => prev.filter((a) => a.id !== id))}
        onExport={setExportIds}
        onImport={() => setImporting(true)}
      />
      <AccountDialogView
        open={editing !== null}
        editing={editing?.kind === 'edit'}
        initial={editedAccount ? { ...editedAccount, accessKeyId: 'AKIAMOCKACCESSKEY', pathStyle: true } : {}}
        testState={testState}
        onTest={test}
        onSave={save}
        onClose={() => setEditing(null)}
      />
      <ExportAccountsDialogView
        open={exportIds !== null}
        count={exportIds?.length ?? 0}
        password={exportPassword}
        onPasswordChange={setExportPassword}
        generating={generating}
        result={exportResult}
        onGenerate={generate}
        onCopy={() => void navigator.clipboard?.writeText(exportResult ?? '')}
        onDownload={() => console.info('[mock] download export', exportResult)}
        onClose={closeExport}
      />
      <ImportAccountsDialogView
        open={importing}
        blob={blob}
        onBlobChange={setBlob}
        onLoadFile={() => setBlob('enc:bW9jay1maWxl')}
        encrypted={encrypted}
        password={importPassword}
        onPasswordChange={setImportPassword}
        checking={checking}
        previewError={previewError}
        preview={preview}
        duplicateMode={duplicateMode}
        onDuplicateModeChange={setDuplicateMode}
        importing={doingImport}
        onImport={runImport}
        onClose={closeImport}
      />
    </>
  );
}
