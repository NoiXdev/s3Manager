/** View-model types shared by the presentational views, the mock harness and phase 2 wiring. */

import type { SupportedLocale } from '../i18n';

export interface AccountVM {
  id: string;
  label: string;
  provider: 'aws' | 'hetzner' | 'custom';
  endpoint?: string;
  region: string;
}

export interface BucketVM {
  name: string;
  objectLock: boolean;
  versioning: 'unversioned' | 'enabled' | 'suspended';
}

export interface EntryVM {
  key: string;
  name: string;
  kind: 'folder' | 'object';
  size: number | null;
  lastModified: string | null;
  storageClass?: string;
}

/** The object the detail view shows; `public: null` means its visibility is unknown. */
export type ObjectVM = EntryVM & { etag: string; contentType: string; public: boolean | null };

export interface VersionVM {
  id: string;
  lastModified: string;
  size: number;
  latest: boolean;
  deleteMarker: boolean;
}

/** One ACL grant; for `type: 'group'` the grantee is the group URI. */
export interface GrantVM {
  grantee: string;
  type: 'group' | 'email' | 'canonical';
  permission: string;
  /** Canonical users only: an optional name shown instead of the id. */
  displayName?: string;
}

export interface MetadataVM {
  contentType: string;
  cacheControl: string;
  contentDisposition: string;
  custom: { key: string; value: string }[];
}

/** `legalHold: null` means the state is unknown (not readable). */
export interface RetentionVM {
  mode: 'GOVERNANCE' | 'COMPLIANCE' | null;
  until: string | null;
  legalHold: boolean | null;
}

/**
 * One entry of the transfer tray. Cancelling goes by kind: a `sync` task is a sync run and is
 * cancelled with `cancelSync({ runId: id })`; uploads and downloads with `transferCancel({ taskId: id })`.
 */
export interface TaskVM {
  id: string;
  kind: 'upload' | 'download' | 'sync';
  label: string;
  state: 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
  loaded: number;
  total: number | null;
  /** Multi-file tasks (bulk download, sync): files finished so far; the tray shows "n/m files". */
  filesDone?: number;
  /** Multi-file tasks: how many files the task covers. */
  filesTotal?: number;
  error?: string;
}

export type Section =
  | 'dashboard'
  | 'files'
  | 'bucketSettings'
  | 'sync'
  | 'accounts'
  | 'settings';

/** Dev-bar toggle for the mock app; views receive it as the `mockState` prop. */
export type MockState = 'ready' | 'empty' | 'loading' | 'error';

/** A file dropped from the desktop, with its `/`-separated path (the dropped folder's name first). Brix DropArea's type. */
export type { DroppedFile } from '@noix-dev/brix-core';

export interface CorsRuleVM {
  allowedOrigins: string[];
  /** A subset of GET, PUT, POST, DELETE, HEAD. */
  allowedMethods: string[];
  allowedHeaders: string[];
  exposeHeaders: string[];
  maxAgeSeconds: number | null;
  /** The rule's ID, kept so a save does not wipe it; absent or null for a new rule. */
  id?: string | null;
}

/** One side of a bucket sync: account, bucket and an optional key prefix. */
export interface EndpointVM {
  accountId: string | null;
  bucket: string | null;
  prefix: string;
}

// Accounts

export interface AccountFormValue {
  label: string;
  provider: AccountVM['provider'];
  region: string;
  /** Custom provider only. */
  endpoint?: string;
  accessKeyId: string;
  /** Empty while editing means "keep the stored secret". */
  secretAccessKey: string;
  /** Custom provider only. */
  pathStyle?: boolean;
}

export type TestState = 'idle' | 'testing' | 'ok' | { error: string };

export type DuplicateMode = 'skip' | 'copy' | 'replace';

export interface ImportPreviewRow {
  label: string;
  provider: AccountVM['provider'];
  /** An account with this name is already stored. */
  exists: boolean;
}

// Dashboard

export type DashboardAccount = AccountVM & {
  /** `null` while the account's buckets are still loading. */
  bucketCount: number | null;
  /** The bucket names shown as shortcuts, once loaded. */
  buckets?: string[];
  /** Why the buckets could not be listed. */
  error?: string;
};

// Sync

export type SyncTab = 'bucket' | 'local';
export type SyncDirection = 'upload' | 'download';

export interface SyncPlanVM {
  toCopy: number;
  upToDate: number;
  bytes: number;
  /** The first few planned operations (the shape of `syncDiff` ops: why each object is copied). */
  sample: { relKey: string; reason: 'missing' | 'size' }[];
}

export interface SyncRunState {
  phase: 'listing' | 'copying';
  copied: number;
  total: number;
  bytesCopied: number;
  bytesTotal: number;
  currentKey?: string;
}

export interface SyncResultVM {
  copied: number;
  bytes: number;
  failed: number;
  canceled: boolean;
  /** The objects that could not be copied, shown as a list under the summary. */
  failures?: { key: string; code: string; message: string }[];
}

export interface SyncChange {
  source?: EndpointVM;
  dest?: EndpointVM;
  direction?: SyncDirection;
  localEndpoint?: EndpointVM;
}

// Settings

export type LinkExpiry = 3600 | 86400 | 604800;
export type LanguagePreference = 'system' | SupportedLocale;

export interface UpdateVM {
  state: 'idle' | 'checking' | 'upToDate' | 'checkFailed' | 'available' | 'downloading' | 'installerOpened' | 'failed';
  /** The version on offer (`available`, `downloading`, `installerOpened`, `failed`). */
  version?: string;
  /** Whether the release carries an installer this app can download. */
  hasInstaller?: boolean;
}

export interface LicenseVM {
  name: string;
  version: string;
  license: string;
  repository?: string | null;
}
