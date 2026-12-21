import { useEffect, useState, type ComponentType } from 'react';
import i18n from '../src/renderer/i18n';
import { applyMode, type AppearanceMode } from '../src/renderer/appearance';
import { BrixProviders } from '../src/renderer/brix/BrixProviders';
import type { MockState, Section } from '../src/renderer/views/types';
import { accounts, buckets } from './fixtures';
import {
  AccountsPlaceholder,
  BucketSettingsPlaceholder,
  DashboardPlaceholder,
  FilesPlaceholder,
  SettingsPlaceholder,
  SyncPlaceholder,
  type SectionProps,
} from './placeholders';

/**
 * One entry per section. A later task swaps its placeholder for the real view
 * by changing the single line for its section.
 */
const SECTION_VIEWS: Record<Section, ComponentType<SectionProps>> = {
  dashboard: DashboardPlaceholder,
  files: FilesPlaceholder,
  bucketSettings: BucketSettingsPlaceholder,
  sync: SyncPlaceholder,
  accounts: AccountsPlaceholder,
  settings: SettingsPlaceholder,
};

const SECTIONS = Object.keys(SECTION_VIEWS) as Section[];
const LANGUAGES = ['en', 'de', 'fr'] as const;
const MODES: AppearanceMode[] = ['system', 'light', 'dark'];
const MOCK_STATES: MockState[] = ['ready', 'empty', 'loading', 'error'];

export function MockApp() {
  const [section, setSection] = useState<Section>('files');
  const [accountId, setAccountId] = useState(accounts[0].id);
  const [bucketName, setBucketName] = useState<string | null>(buckets[accounts[0].id][0]?.name ?? null);
  const [prefix, setPrefix] = useState('');
  const [selection, setSelection] = useState<string[]>([]);

  const [language, setLanguage] = useState<(typeof LANGUAGES)[number]>('en');
  const [mode, setMode] = useState<AppearanceMode>('system');
  const [mockState, setMockState] = useState<MockState>('ready');

  useEffect(() => {
    void i18n.changeLanguage(language);
  }, [language]);

  const account = accounts.find((a) => a.id === accountId) ?? null;
  const bucket = buckets[accountId]?.find((b) => b.name === bucketName) ?? null;
  const View = SECTION_VIEWS[section];

  return (
    <BrixProviders language={language}>
      <View
        mockState={mockState}
        account={account}
        bucket={bucket}
        prefix={prefix}
        selection={selection}
        setSection={setSection}
        setAccountId={setAccountId}
        setBucketName={setBucketName}
        setPrefix={setPrefix}
        setSelection={setSelection}
      />
      <aside
        aria-label="Mock controls"
        className="fixed right-3 bottom-3 z-50 flex flex-wrap items-center gap-3 rounded-lg border bg-[Canvas] p-2 text-xs text-[CanvasText] shadow-lg"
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
            onChange={(e) => {
              const next = e.target.value as AppearanceMode;
              setMode(next);
              applyMode(next);
            }}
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
