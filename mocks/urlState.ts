import type { AppearanceMode } from '../src/renderer/appearance';
import { SUPPORTED_LOCALES, type SupportedLocale } from '../src/renderer/i18n';
import type { BucketSettingsTab } from '../src/renderer/views/bucket/BucketSettingsView';
import type { DetailTab } from '../src/renderer/views/files/ObjectDetailView';
import type { MockState, Section, SyncTab } from '../src/renderer/views/types';

export type FilesDialog = 'newFolder' | 'uploadLink' | 'move';
export type AccountsDialog = 'add' | 'edit' | 'export' | 'import';
export type SyncStage = 'form' | 'preview' | 'running';

/**
 * The state a mock page opens in, read once from its URL so a screenshot tool that cannot click can
 * still reach every screen. The path names the screen (and becomes the screenshot's file name); the
 * query carries the data around it.
 *
 * Paths: `/dashboard`, `/dashboard/loaded`, `/files`, `/files/detail` and `/files/detail-<tab>`, `/files/new-folder`,
 * `/files/upload-link`, `/files/move`, `/files/create-bucket`, `/files/tasks`,
 * `/bucket-settings[/cors|/cors-json|/versioning|/object-lock]`,
 * `/sync[/bucket|/bucket-preview|/bucket-running|/local]`,
 * `/accounts[/add|/edit|/export|/import]`, `/settings`.
 *
 * Query: `lang` (en, de, …), `mode` (system, light, dark), `state` (ready, empty, loading, error),
 * `controls=off` (hides the mock control bar), `bucket`, `prefix` and `object` (a key; opens it).
 */
export interface MockBoot {
  section: Section;
  language: SupportedLocale;
  /** `null`: keep the mode the page booted with. */
  mode: AppearanceMode | null;
  mockState: MockState;
  controls: boolean;
  bucket: string | null;
  /** `null`: the parent of `object`, else the bucket root. */
  prefix: string | null;
  object: string | null;
  detailTab: DetailTab | null;
  filesDialog: FilesDialog | null;
  createBucket: boolean;
  tasksOpen: boolean;
  bucketTab: BucketSettingsTab;
  corsMode: 'form' | 'json';
  syncTab: SyncTab;
  syncStage: SyncStage;
  accountsDialog: AccountsDialog | null;
  /** Every dashboard account loaded, instead of the ready mock's one loading and one failed account. */
  dashboardLoaded: boolean;
}

export const DEFAULT_BOOT: MockBoot = {
  section: 'files',
  language: 'en',
  mode: null,
  mockState: 'ready',
  controls: true,
  bucket: null,
  prefix: null,
  object: null,
  detailTab: null,
  filesDialog: null,
  createBucket: false,
  tasksOpen: false,
  bucketTab: 'cors',
  corsMode: 'form',
  syncTab: 'bucket',
  syncStage: 'form',
  accountsDialog: null,
  dashboardLoaded: false,
};

const SECTION_PATHS: Record<string, Section> = {
  dashboard: 'dashboard',
  files: 'files',
  'bucket-settings': 'bucketSettings',
  sync: 'sync',
  accounts: 'accounts',
  settings: 'settings',
};

const DETAIL_TABS: DetailTab[] = ['details', 'versions', 'permissions', 'metadata', 'retention'];
const MODES: AppearanceMode[] = ['system', 'light', 'dark'];
const MOCK_STATES: MockState[] = ['ready', 'empty', 'loading', 'error'];

/** Each screen's sub-paths and what they change; an unknown one leaves the screen at its default. */
const SUB_PATHS: Partial<Record<Section, Record<string, Partial<MockBoot>>>> = {
  dashboard: {
    loaded: { dashboardLoaded: true },
  },
  files: {
    detail: { detailTab: 'details' },
    ...Object.fromEntries(DETAIL_TABS.map((tab) => [`detail-${tab}`, { detailTab: tab }])),
    'new-folder': { filesDialog: 'newFolder' },
    'upload-link': { filesDialog: 'uploadLink' },
    move: { filesDialog: 'move' },
    'create-bucket': { createBucket: true },
    tasks: { tasksOpen: true },
  },
  bucketSettings: {
    cors: { bucketTab: 'cors' },
    'cors-json': { bucketTab: 'cors', corsMode: 'json' },
    versioning: { bucketTab: 'versioning' },
    'object-lock': { bucketTab: 'objectLock' },
  },
  sync: {
    bucket: { syncTab: 'bucket' },
    'bucket-preview': { syncTab: 'bucket', syncStage: 'preview' },
    'bucket-running': { syncTab: 'bucket', syncStage: 'running' },
    local: { syncTab: 'local' },
  },
  accounts: {
    add: { accountsDialog: 'add' },
    edit: { accountsDialog: 'edit' },
    export: { accountsDialog: 'export' },
    import: { accountsDialog: 'import' },
  },
};

const oneOf = <T extends string>(value: string | null, allowed: readonly T[]): T | null =>
  value !== null && (allowed as readonly string[]).includes(value) ? (value as T) : null;

/** Reads a mock URL's path and query; anything it does not know falls back to the default. */
export function parseMockUrl(pathname: string, search: string): MockBoot {
  const query = new URLSearchParams(search);
  const [sectionPath, subPath] = pathname.split('/').filter(Boolean);
  const section = (sectionPath && SECTION_PATHS[sectionPath]) || DEFAULT_BOOT.section;
  const sub = subPath ? (SUB_PATHS[section]?.[subPath] ?? {}) : {};
  const text = (name: string) => {
    const value = query.get(name);
    return value === null || value === '' ? null : value;
  };

  return {
    ...DEFAULT_BOOT,
    ...sub,
    section,
    language: oneOf(query.get('lang'), SUPPORTED_LOCALES) ?? DEFAULT_BOOT.language,
    mode: oneOf(query.get('mode'), MODES),
    mockState: oneOf(query.get('state'), MOCK_STATES) ?? DEFAULT_BOOT.mockState,
    controls: query.get('controls') !== 'off',
    bucket: text('bucket'),
    prefix: query.get('prefix'),
    object: text('object'),
  };
}

/** The folder an object key sits in (`''` at the bucket root). */
export function parentOf(key: string): string {
  return key.slice(0, key.lastIndexOf('/') + 1);
}
