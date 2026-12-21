/** View-model types shared by the presentational views, the mock harness and phase 2 wiring. */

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

export interface TaskVM {
  id: string;
  kind: 'upload' | 'download' | 'sync';
  label: string;
  state: 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
  loaded: number;
  total: number | null;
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
}

/** One side of a bucket sync: account, bucket and an optional key prefix. */
export interface EndpointVM {
  accountId: string | null;
  bucket: string | null;
  prefix: string;
}
