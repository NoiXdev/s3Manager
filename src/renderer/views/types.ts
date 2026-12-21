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
