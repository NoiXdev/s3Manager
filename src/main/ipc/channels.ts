import type { ProviderId } from '../s3/providers';
import type { Result } from '../shared/result';
import type { ListObjectsResult, ObjectMetadata } from '../s3/objects';
import type { Visibility } from '../s3/visibility';
import type { Account } from '../storage/accountsRepo';
import type { CorsRule } from '../s3/cors';
import type { VersioningStatus } from '../s3/versioning';
import type { ObjectLockStatus, DefaultRetention } from '../s3/objectLock';
import type { ObjectVersion } from '../s3/objectVersions';
import type { ObjectRetention, LegalHoldStatus } from '../s3/objectRetention';
import type { Endpoint, SyncPlan, SyncResult } from '../s3/sync';
import type { LocalSyncArgs } from '../s3/localSync';
import type { AppSettings, AppInfo } from '../settings/appSettings';
import type { UpdateInfo } from '../update/checkForUpdate';
import type { ObjectAcl } from '../s3/objectAcl';
import type { EditableMetadata } from '../s3/objectMetadata';
import type { ImportPreview } from '../accounts/accountTransfer';

export const CH = {
  accountsList: 'accounts:list',
  accountsCreate: 'accounts:create',
  accountsUpdate: 'accounts:update',
  accountsRemove: 'accounts:remove',
  accountsTest: 'accounts:test',
  accountsExport: 'accounts:export',
  accountsImport: 'accounts:import',
  accountsImportPreview: 'accounts:importPreview',
  encryptionAvailable: 'secrets:available',
  listBuckets: 's3:listBuckets',
  createBucket: 's3:createBucket',
  listObjects: 's3:listObjects',
  headObject: 's3:headObject',
  objectVisibility: 's3:objectVisibility',
  setObjectVisibility: 's3:setObjectVisibility',
  presignGet: 's3:presignGet',
  presignPut: 's3:presignPut',
  deleteObject: 's3:deleteObject',
  deleteFolder: 's3:deleteFolder',
  uploadObject: 's3:uploadObject',
  downloadObject: 's3:downloadObject',
  downloadMany: 's3:downloadMany',
  transferCancel: 's3:transferCancel',
  getBucketCors: 's3:getBucketCors',
  putBucketCors: 's3:putBucketCors',
  deleteBucketCors: 's3:deleteBucketCors',
  getBucketVersioning: 's3:getBucketVersioning',
  putBucketVersioning: 's3:putBucketVersioning',
  listObjectVersions: 's3:listObjectVersions',
  restoreObjectVersion: 's3:restoreObjectVersion',
  deleteObjectVersion: 's3:deleteObjectVersion',
  removeDeleteMarker: 's3:removeDeleteMarker',
  getObjectLockConfig: 's3:getObjectLockConfig',
  putObjectLockConfig: 's3:putObjectLockConfig',
  getObjectRetention: 's3:getObjectRetention',
  putObjectRetention: 's3:putObjectRetention',
  getObjectLegalHold: 's3:getObjectLegalHold',
  putObjectLegalHold: 's3:putObjectLegalHold',
  createFolder: 's3:createFolder',
  moveObject: 's3:moveObject',
  moveFolder: 's3:moveFolder',
  syncPlan: 'sync:plan',
  syncRun: 'sync:run',
  syncCancel: 'sync:cancel',
  localSyncPlan: 'sync:localPlan',
  localSyncRun: 'sync:localRun',
  selectDirectory: 'sync:selectDirectory',
  getSettings: 'settings:get',
  setSettings: 'settings:set',
  getAppInfo: 'app:getInfo',
  openExternal: 'shell:openExternal',
  saveTextFile: 'util:saveTextFile',
  openTextFile: 'util:openTextFile',
  checkForUpdate: 'app:checkForUpdate',
  downloadUpdate: 'app:downloadUpdate',
  getObjectAcl: 's3:getObjectAcl',
  putObjectAcl: 's3:putObjectAcl',
  getEditableMetadata: 's3:getEditableMetadata',
  updateObjectMetadata: 's3:updateObjectMetadata',
} as const;

export interface CreateAccountInput {
  label: string;
  provider: ProviderId;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** Custom providers only: the full endpoint URL the client should target. */
  endpoint?: string;
  /** Custom providers only: whether to use path-style addressing. */
  forcePathStyle?: boolean;
}

export interface UpdateAccountInput {
  id: string;
  label: string;
  provider: ProviderId;
  region: string;
  accessKeyId: string;
  /** Blank/omitted keeps the stored secret; a value replaces it. */
  secretAccessKey?: string;
  endpoint?: string;
  forcePathStyle?: boolean;
}

/** Test input: secret optional so edit-mode can reuse the stored secret by id. */
export interface TestAccountInput {
  id?: string;
  label: string;
  provider: ProviderId;
  region: string;
  accessKeyId: string;
  secretAccessKey?: string;
  endpoint?: string;
  forcePathStyle?: boolean;
}

// Map of channel -> { args, response } shapes. Used by preload + register.
export interface ApiMap {
  [CH.accountsList]: { args: []; res: Result<Account[]> };
  [CH.accountsCreate]: { args: [CreateAccountInput]; res: Result<Account> };
  [CH.accountsUpdate]: { args: [UpdateAccountInput]; res: Result<Account> };
  [CH.accountsRemove]: { args: [string]; res: Result<true> };
  [CH.accountsTest]: { args: [TestAccountInput]; res: Result<true> };
  [CH.accountsExport]: { args: [{ accountIds: string[]; password?: string }]; res: Result<string> };
  [CH.accountsImport]: { args: [{ blob: string; password?: string; onDuplicate?: 'skip' | 'copy' | 'replace' }]; res: Result<Account[]> };
  [CH.accountsImportPreview]: { args: [{ blob: string; password?: string }]; res: Result<ImportPreview> };
  [CH.encryptionAvailable]: { args: []; res: Result<boolean> };
  [CH.listBuckets]: { args: [string]; res: Result<string[]> };
  [CH.createBucket]: { args: [{ accountId: string; bucket: string; objectLock: boolean; versioning: boolean }]; res: Result<true> };
  [CH.listObjects]: { args: [{ accountId: string; bucket: string; prefix: string; continuationToken?: string }]; res: Result<ListObjectsResult> };
  [CH.headObject]: { args: [{ accountId: string; bucket: string; key: string }]; res: Result<ObjectMetadata> };
  [CH.objectVisibility]: { args: [{ accountId: string; bucket: string; key: string }]; res: Result<Visibility> };
  [CH.setObjectVisibility]: { args: [{ accountId: string; bucket: string; key: string; visibility: 'public' | 'private' }]; res: Result<Visibility> };
  [CH.presignGet]: { args: [{ accountId: string; bucket: string; key: string; expiresIn: number; versionId?: string }]; res: Result<string> };
  [CH.presignPut]: { args: [{ accountId: string; bucket: string; key: string; expiresIn: number }]; res: Result<string> };
  [CH.deleteObject]: { args: [{ accountId: string; bucket: string; key: string }]; res: Result<number> };
  [CH.deleteFolder]: { args: [{ accountId: string; bucket: string; prefix: string }]; res: Result<number> };
  [CH.uploadObject]: { args: [{ accountId: string; bucket: string; key: string; filePath: string; contentType?: string; uploadId: string }]; res: Result<{ key: string }> };
  [CH.transferCancel]: { args: [{ taskId: string }]; res: Result<{ cancelled: boolean }> };
  [CH.downloadObject]: { args: [{ accountId: string; bucket: string; key: string; versionId?: string; taskId: string }]; res: Result<{ path: string | null }> };
  [CH.downloadMany]: { args: [{ accountId: string; bucket: string; basePrefix: string; items: { key: string; kind: 'folder' | 'object'; size?: number }[]; conflict: 'skip' | 'overwrite' | 'keepBoth'; taskId: string; retryOf?: string }]; res: Result<{ dir: string | null; count: number; skipped: string[]; failed: string[]; conflicts: string[] }> };
  [CH.getBucketCors]: { args: [{ accountId: string; bucket: string }]; res: Result<CorsRule[]> };
  [CH.putBucketCors]: { args: [{ accountId: string; bucket: string; rules: CorsRule[] }]; res: Result<true> };
  [CH.deleteBucketCors]: { args: [{ accountId: string; bucket: string }]; res: Result<true> };
  [CH.getBucketVersioning]: { args: [{ accountId: string; bucket: string }]; res: Result<{ status: VersioningStatus }> };
  [CH.putBucketVersioning]: { args: [{ accountId: string; bucket: string; enabled: boolean }]; res: Result<true> };
  [CH.listObjectVersions]: { args: [{ accountId: string; bucket: string; key: string }]; res: Result<ObjectVersion[]> };
  [CH.restoreObjectVersion]: { args: [{ accountId: string; bucket: string; key: string; versionId: string }]; res: Result<true> };
  [CH.deleteObjectVersion]: { args: [{ accountId: string; bucket: string; key: string; versionId: string }]; res: Result<true> };
  [CH.removeDeleteMarker]: { args: [{ accountId: string; bucket: string; key: string; versionId: string }]; res: Result<true> };
  [CH.getObjectLockConfig]: { args: [{ accountId: string; bucket: string }]; res: Result<ObjectLockStatus> };
  [CH.putObjectLockConfig]: { args: [{ accountId: string; bucket: string; retention: DefaultRetention | null }]; res: Result<true> };
  [CH.getObjectRetention]: { args: [{ accountId: string; bucket: string; key: string }]; res: Result<ObjectRetention> };
  [CH.putObjectRetention]: { args: [{ accountId: string; bucket: string; key: string; retainUntil: string }]; res: Result<true> };
  [CH.getObjectLegalHold]: { args: [{ accountId: string; bucket: string; key: string }]; res: Result<LegalHoldStatus> };
  [CH.putObjectLegalHold]: { args: [{ accountId: string; bucket: string; key: string; status: LegalHoldStatus }]; res: Result<true> };
  [CH.createFolder]: { args: [{ accountId: string; bucket: string; prefix: string; name: string }]; res: Result<{ key: string }> };
  [CH.moveObject]: { args: [{ accountId: string; bucket: string; sourceKey: string; destKey: string }]; res: Result<{ key: string }> };
  [CH.moveFolder]: { args: [{ accountId: string; bucket: string; sourcePrefix: string; destPrefix: string }]; res: Result<{ count: number }> };
  [CH.syncPlan]: { args: [{ source: Endpoint; dest: Endpoint }]; res: Result<SyncPlan> };
  [CH.syncRun]: { args: [{ source: Endpoint; dest: Endpoint; runId: string }]; res: Result<SyncResult> };
  [CH.syncCancel]: { args: [{ runId: string }]; res: Result<{ cancelled: boolean }> };
  [CH.localSyncPlan]: { args: [LocalSyncArgs]; res: Result<SyncPlan> };
  [CH.localSyncRun]: { args: [LocalSyncArgs & { runId: string }]; res: Result<SyncResult> };
  [CH.selectDirectory]: { args: []; res: Result<string | null> };
  [CH.getSettings]: { args: []; res: Result<AppSettings> };
  [CH.setSettings]: { args: [Partial<AppSettings>]; res: Result<AppSettings> };
  [CH.getAppInfo]: { args: []; res: Result<AppInfo> };
  [CH.openExternal]: { args: [string]; res: Result<true> };
  [CH.saveTextFile]: { args: [{ defaultName: string; contents: string }]; res: Result<{ saved: boolean }> };
  [CH.openTextFile]: { args: []; res: Result<string | null> };
  [CH.checkForUpdate]: { args: []; res: Result<UpdateInfo> };
  [CH.downloadUpdate]: { args: [{ url: string; fileName: string }]; res: Result<{ path: string }> };
  [CH.getObjectAcl]: { args: [{ accountId: string; bucket: string; key: string }]; res: Result<ObjectAcl> };
  [CH.putObjectAcl]: { args: [{ accountId: string; bucket: string; key: string; acl: ObjectAcl }]; res: Result<true> };
  [CH.getEditableMetadata]: { args: [{ accountId: string; bucket: string; key: string }]; res: Result<EditableMetadata> };
  [CH.updateObjectMetadata]: { args: [{ accountId: string; bucket: string; key: string; contentType: string | null; cacheControl: string | null; contentDisposition: string | null; metadata: Record<string, string> }]; res: Result<true> };
}

/** One-way main→renderer channel for upload progress (not an invoke channel,
 *  so intentionally not part of CH/ApiMap). */
export const UPLOAD_PROGRESS_CHANNEL = 's3:uploadProgress';

export interface UploadProgress {
  uploadId: string;
  loaded: number;
  total: number | null;
}

/** One-way main→renderer channel for download progress (mirrors UPLOAD_PROGRESS_CHANNEL). */
export const DOWNLOAD_PROGRESS_CHANNEL = 's3:downloadProgress';

export interface DownloadProgress {
  taskId: string;
  loaded: number;
  total: number | null;
  /** Set by bulk download only. */
  filesDone?: number;
  filesTotal?: number;
}

/** One-way main→renderer channel for sync progress (mirrors UPLOAD_PROGRESS_CHANNEL). */
export const SYNC_PROGRESS_CHANNEL = 's3:syncProgress';
export type { SyncProgress } from '../s3/sync';
