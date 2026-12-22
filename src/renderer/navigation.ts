import type { Section } from './views/types';
import type { DetailTab } from './views/files/ObjectDetailView';
import type { BucketSettingsTab } from './views/bucket/BucketSettingsView';

export interface NavState {
  section: Section;
  accountId: string | null;
  bucket: string | null;
  /** '' = bucket root, else ends with '/'. */
  prefix: string;
  selectedKeys: string[];
  /** Object shown in the detail panel. */
  openKey: string | null;
  detailTab: DetailTab;
  bucketTab: BucketSettingsTab;
}

export type NavAction =
  | { type: 'section'; section: Section }
  | { type: 'account'; accountId: string | null }
  | { type: 'bucket'; bucket: string | null } // also switches to section 'files'
  | { type: 'prefix'; prefix: string }
  | { type: 'select'; keys: string[] }
  | { type: 'open'; key: string | null }
  | { type: 'detailTab'; tab: DetailTab }
  | { type: 'bucketTab'; tab: BucketSettingsTab }
  | { type: 'openBucketSettings'; bucket: string }
  | { type: 'accountRemoved'; accountId: string }
  /** Deleted or moved away in `bucket` of `accountId`; ignored once another bucket is shown. */
  | { type: 'keysGone'; accountId: string; bucket: string; keys: string[] };

export const initialNav: NavState = {
  section: 'files',
  accountId: null,
  bucket: null,
  prefix: '',
  selectedKeys: [],
  openKey: null,
  detailTab: 'details',
  bucketTab: 'cors',
};

/** The bucket settings show one bucket; without a bucket they fall back to Files ("Select a bucket"). */
const sectionWithoutBucket = (section: Section): Section => (section === 'bucketSettings' ? 'files' : section);

function switchAccount(state: NavState, accountId: string | null): NavState {
  if (state.accountId === accountId) return state;
  return {
    ...state,
    section: sectionWithoutBucket(state.section),
    accountId,
    bucket: null,
    prefix: '',
    selectedKeys: [],
    openKey: null,
  };
}

export function navReducer(state: NavState, action: NavAction): NavState {
  switch (action.type) {
    case 'section':
      return state.section === action.section ? state : { ...state, section: action.section };
    case 'account':
      return switchAccount(state, action.accountId);
    case 'bucket':
      return {
        ...state,
        section: 'files',
        bucket: action.bucket,
        prefix: '',
        selectedKeys: [],
        openKey: null,
      };
    case 'prefix':
      if (state.prefix === action.prefix) return state;
      return { ...state, prefix: action.prefix, selectedKeys: [], openKey: null };
    case 'select':
      return { ...state, selectedKeys: action.keys };
    case 'open':
      return state.openKey === action.key ? state : { ...state, openKey: action.key };
    case 'detailTab':
      return state.detailTab === action.tab ? state : { ...state, detailTab: action.tab };
    case 'bucketTab':
      return state.bucketTab === action.tab ? state : { ...state, bucketTab: action.tab };
    case 'openBucketSettings':
      return {
        ...state,
        bucket: action.bucket,
        section: 'bucketSettings',
        bucketTab: 'cors',
        prefix: '',
        selectedKeys: [],
        openKey: null,
      };
    case 'accountRemoved':
      return state.accountId === action.accountId ? switchAccount(state, null) : state;
    case 'keysGone': {
      // A long move or delete may end after the user went to another bucket: its keys mean nothing there.
      if (action.accountId !== state.accountId || action.bucket !== state.bucket) return state;
      const isGone = (key: string) =>
        action.keys.some((k) => key === k || (k.endsWith('/') && key.startsWith(k)));
      const selectedKeys = state.selectedKeys.filter((k) => !isGone(k));
      const openGone = state.openKey !== null && isGone(state.openKey);
      if (selectedKeys.length === state.selectedKeys.length && !openGone) return state;
      return { ...state, selectedKeys, openKey: openGone ? null : state.openKey };
    }
  }
}
