import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import type { TreeNavRow } from '@noix-dev/brix-react';
import i18n, { SUPPORTED_LOCALES } from '../src/renderer/i18n';
import { applyMode, type AppearanceMode } from '../src/renderer/appearance';
import { BrixProviders } from '../src/renderer/brix/BrixProviders';
import { AppShellView } from '../src/renderer/views/shell/AppShellView';
import { splitTreeKey } from '../src/renderer/views/files/drag';
import { CreateBucketDialogView } from '../src/renderer/views/buckets/CreateBucketDialogView';
import { AccountDialogView, type TestState } from '../src/renderer/views/accounts/AccountDialogView';
import type { MockState, Section, TaskVM } from '../src/renderer/views/types';
import { accounts, buckets, entries, tasks as fixtureTasks } from './fixtures';
import { BucketSettingsSection } from './BucketSettingsSection';
import { FilesSection } from './FilesSection';
import { SyncSection } from './SyncSection';
import { AccountsSection } from './AccountsSection';
import { DashboardSection } from './DashboardSection';
import { SettingsSection } from './SettingsSection';
import type { SectionProps } from './placeholders';

/**
 * One entry per section. A later task swaps its placeholder for the real view
 * by changing the single line for its section.
 */
const SECTION_VIEWS: Record<Section, ComponentType<SectionProps>> = {
  dashboard: DashboardSection,
  files: FilesSection,
  bucketSettings: BucketSettingsSection,
  sync: SyncSection,
  accounts: AccountsSection,
  settings: SettingsSection,
};

const SECTIONS = Object.keys(SECTION_VIEWS) as Section[];
const LANGUAGES = SUPPORTED_LOCALES;
const MODES: AppearanceMode[] = ['system', 'light', 'dark'];
const MOCK_STATES: MockState[] = ['ready', 'empty', 'loading', 'error'];

const FINISHED: TaskVM['state'][] = ['done', 'failed', 'cancelled'];
const TREE_LOAD_MS = 300;
/** Simulated round trip of the shell's dialogs; a name containing "fail" fails. */
const DIALOG_MS = 700;

export function MockApp() {
  const [section, setSection] = useState<Section>('files');
  const [accountId, setAccountId] = useState(accounts[0].id);
  const [bucketName, setBucketName] = useState<string | null>(buckets[accounts[0].id][0]?.name ?? null);
  const [prefix, setPrefix] = useState('');
  const [selection, setSelection] = useState<string[]>([]);

  const [loadedFolders, setLoadedFolders] = useState<Record<string, TreeNavRow[]>>({});
  const pendingLoads = useRef(new Set<string>());
  const loadTimers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const [tasks, setTasks] = useState<TaskVM[]>(fixtureTasks);

  const [language, setLanguage] = useState<(typeof LANGUAGES)[number]>('en');
  const [mode, setMode] = useState<AppearanceMode>('system');
  const [mockState, setMockState] = useState<MockState>('ready');

  const [createBucketOpen, setCreateBucketOpen] = useState(false);
  const [creatingBucket, setCreatingBucket] = useState(false);
  const [createBucketError, setCreateBucketError] = useState<string | null>(null);
  const [addAccountOpen, setAddAccountOpen] = useState(false);
  const [addAccountTest, setAddAccountTest] = useState<TestState>('idle');
  const dialogTimers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const later = (ms: number, fn: () => void) => {
    const timer = setTimeout(() => {
      dialogTimers.current.delete(timer);
      fn();
    }, ms);
    dialogTimers.current.add(timer);
  };
  useEffect(() => {
    const live = dialogTimers.current;
    return () => live.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    void i18n.changeLanguage(language);
  }, [language]);

  const account = accounts.find((a) => a.id === accountId) ?? null;
  const bucket = buckets[accountId]?.find((b) => b.name === bucketName) ?? null;
  const View = SECTION_VIEWS[section];
  const changeMode = (next: AppearanceMode) => {
    setMode(next);
    applyMode(next);
  };

  const tree = useMemo(() => {
    const rowsOf = (parentKey: string | null, source: TreeNavRow[]): TreeNavRow[] =>
      source.flatMap((row) => [
        { ...row, parentKey, unloaded: !(row.key in loadedFolders) },
        ...rowsOf(row.key, loadedFolders[row.key] ?? []),
      ]);
    const top = (buckets[accountId] ?? []).map((b): TreeNavRow => ({ key: b.name, label: b.name }));
    return rowsOf(null, top);
  }, [accountId, loadedFolders]);

  const changeAccount = (id: string) => {
    setAccountId(id);
    setBucketName(buckets[id]?.[0]?.name ?? null);
    setPrefix('');
    setSelection([]);
    setLoadedFolders({});
    pendingLoads.current.clear();
    loadTimers.current.forEach(clearTimeout);
    loadTimers.current.clear();
  };
  const changeBucket = (name: string | null) => {
    setBucketName(name);
    setPrefix('');
    setSelection([]);
  };
  const changePrefix = (next: string) => {
    setPrefix(next);
    setSelection([]);
  };
  const selectTreeKey = (key: string) => {
    const target = splitTreeKey(key);
    setBucketName(target.bucket);
    setPrefix(target.prefix);
    setSelection([]);
    setSection('files');
  };
  const loadTreeChildren = (key: string) => {
    if (key in loadedFolders || pendingLoads.current.has(key)) return;
    pendingLoads.current.add(key);
    const { bucket: loadBucket, prefix: loadPrefix } = splitTreeKey(key);
    const timer = setTimeout(() => {
      loadTimers.current.delete(timer);
      pendingLoads.current.delete(key);
      const children = entries(loadPrefix)
        .filter((e) => e.kind === 'folder')
        .map((e): TreeNavRow => ({ key: `${loadBucket}/${e.key}`, label: e.name.replace(/\/$/, '') }));
      setLoadedFolders((prev) => ({ ...prev, [key]: children }));
    }, TREE_LOAD_MS);
    loadTimers.current.add(timer);
  };
  const patchTask = (id: string, patch: Partial<TaskVM>) =>
    setTasks((prev) => prev.map((task) => (task.id === id ? { ...task, ...patch } : task)));
  const taskHandlers = {
    onCancel: (id: string) => patchTask(id, { state: 'cancelled' }),
    onRetry: (id: string) => patchTask(id, { state: 'running', loaded: 0, error: undefined }),
    onRemove: (id: string) => setTasks((prev) => prev.filter((task) => task.id !== id)),
    onClearFinished: () => setTasks((prev) => prev.filter((task) => !FINISHED.includes(task.state))),
  };

  return (
    <BrixProviders language={language}>
      <AppShellView
        accounts={accounts}
        accountId={accountId}
        onAccountChange={changeAccount}
        onAddAccount={() => {
          setAddAccountTest('idle');
          setAddAccountOpen(true);
        }}
        onCreateBucket={() => {
          setCreateBucketError(null);
          setCreatingBucket(false);
          setCreateBucketOpen(true);
        }}
        tree={tree}
        currentTreeKey={bucketName ? (prefix ? `${bucketName}/${prefix}` : bucketName) : undefined}
        onTreeSelect={selectTreeKey}
        onTreeLoadChildren={loadTreeChildren}
        onTreeMove={(keys, target) => console.info('[mock] tree move', keys, '->', target)}
        onTreeDropFiles={(files, target) =>
          console.info(
            '[mock] tree drop files',
            target,
            files.map((f) => f.path),
          )
        }
        onTreeUnreadableFiles={(paths) => console.info('[mock] tree unreadable files', paths)}
        treeRowActions={(row) =>
          row.parentKey == null
            ? [
                {
                  label: i18n.t('shell.bucketSettings'),
                  handler: () => {
                    changeBucket(row.key);
                    setSection('bucketSettings');
                  },
                },
              ]
            : []
        }
        section={section}
        onSectionChange={setSection}
        tasks={tasks}
        taskHandlers={taskHandlers}
      >
        <View
          mockState={mockState}
          account={account}
          bucket={bucket}
          prefix={prefix}
          selection={selection}
          setSection={setSection}
          setAccountId={changeAccount}
          setBucketName={changeBucket}
          setPrefix={changePrefix}
          setSelection={setSelection}
          mode={mode}
          setMode={changeMode}
          language={language}
          setLanguage={setLanguage}
        />
      </AppShellView>
      <CreateBucketDialogView
        open={createBucketOpen}
        creating={creatingBucket}
        error={createBucketError}
        onCreate={(value) => {
          setCreatingBucket(true);
          setCreateBucketError(null);
          later(DIALOG_MS, () => {
            setCreatingBucket(false);
            if (value.name.includes('fail')) {
              setCreateBucketError(`BucketAlreadyExists: ${value.name} is taken`);
              return;
            }
            console.info('[mock] create bucket', accountId, value);
            setCreateBucketOpen(false);
          });
        }}
        onClose={() => setCreateBucketOpen(false)}
      />
      <AccountDialogView
        open={addAccountOpen}
        initial={{}}
        editing={false}
        testState={addAccountTest}
        onTest={(value) => {
          setAddAccountTest('testing');
          later(DIALOG_MS, () =>
            setAddAccountTest(value.label.includes('fail') ? { error: 'Could not reach the endpoint: connection refused' } : 'ok'),
          );
        }}
        onSave={(value) => {
          console.info('[mock] quick add account', { ...value, secretAccessKey: '***' });
          setAddAccountOpen(false);
        }}
        onClose={() => setAddAccountOpen(false)}
      />
      <aside
        aria-label="Mock controls"
        className="fixed right-3 top-3 z-50 flex flex-wrap items-center gap-3 rounded-lg border bg-[Canvas] p-2 text-xs text-[CanvasText] shadow-lg"
      >
        <label>
          Section{' '}
          <select value={section} onChange={(e) => setSection(e.target.value as Section)}>
            {SECTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label>
          Mode{' '}
          <select
            value={mode}
            onChange={(e) => changeMode(e.target.value as AppearanceMode)}
          >
            {MODES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label>
          Language{' '}
          <select value={language} onChange={(e) => setLanguage(e.target.value as (typeof LANGUAGES)[number])}>
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          State{' '}
          <select value={mockState} onChange={(e) => setMockState(e.target.value as MockState)}>
            {MOCK_STATES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      </aside>
    </BrixProviders>
  );
}
