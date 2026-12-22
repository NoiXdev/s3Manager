import { basename } from 'node:path';
import { CH, UPLOAD_PROGRESS_CHANNEL, DOWNLOAD_PROGRESS_CHANNEL, SYNC_PROGRESS_CHANNEL, type CreateAccountInput, type UpdateAccountInput, type TestAccountInput } from './channels';
import { ok, err, type Result } from '../shared/result';
import { resolveEndpoint, getProvider, PROVIDERS, bucketLocationConstraint, type ProviderId } from '../s3/providers';
import { createClient } from '../s3/clientFactory';
import { createClientForAccount } from '../s3/accountClients';
import {
  listBuckets,
  listObjects,
  headObject,
  presignGetUrl,
  presignPutUrl,
  deleteObject,
  deleteFolder,
  uploadObject,
  downloadObject,
  toErr,
} from '../s3/objects';
import { bulkDownload, CONFLICT_POLICIES, type ConflictPolicy } from '../s3/bulkDownload';
import { getObjectVisibility, setObjectVisibility } from '../s3/visibility';
import { getBucketCors, putBucketCors, deleteBucketCors } from '../s3/cors';
import type { CorsRule } from '../s3/cors';
import { getBucketVersioning, putBucketVersioning } from '../s3/versioning';
import { listObjectVersions, restoreObjectVersion, deleteObjectVersion, removeDeleteMarker } from '../s3/objectVersions';
import { getObjectLockConfig, putObjectLockConfig } from '../s3/objectLock';
import { getObjectRetention, putObjectRetention, getObjectLegalHold, putObjectLegalHold } from '../s3/objectRetention';
import type { LegalHoldStatus } from '../s3/objectRetention';
import { getObjectAcl, putObjectAcl } from '../s3/objectAcl';
import type { ObjectAcl } from '../s3/objectAcl';
import { getEditableMetadata, updateObjectMetadata } from '../s3/objectMetadata';
import { createFolder, moveObject, moveFolder } from '../s3/transfer';
import { createBucket } from '../s3/buckets';
import { exportAccounts, importAccounts, TransferError, peekEnvelope } from '../accounts/accountTransfer';
import type { ExportAccount, ImportPreview } from '../accounts/accountTransfer';
import { checkForUpdate } from '../update/checkForUpdate';
import { downloadInstaller } from '../update/downloadInstaller';
import { planSync, runSync, type Endpoint } from '../s3/sync';
import { planLocalSync, runLocalSync } from '../s3/localSync';
import type { LocalSyncArgs } from '../s3/localSync';
import type { DefaultRetention } from '../s3/objectLock';
import type { AccountsRepo, Account } from '../storage/accountsRepo';
import type { SecretsStore, Crypto } from '../storage/secrets';
import type { SettingsRepo } from '../storage/settingsRepo';
import type { DB } from '../storage/db';
import { TransferRegistry } from '../transfers/registry';
import { readSettings, writeSettings } from '../settings/appSettings';
import type { AppSettings } from '../settings/appSettings';

export interface IpcMainLike {
  handle(channel: string, listener: (event: unknown, ...args: unknown[]) => unknown): void;
}

export interface RegisterDeps {
  accounts: AccountsRepo;
  secrets: SecretsStore;
  settings: SettingsRepo;
  crypto: Crypto;
  db: DB;
  /** Shows a native save dialog; resolves the chosen path, or null if cancelled. */
  saveDialog: (defaultFileName: string) => Promise<string | null>;
  /** Shows a native folder picker; resolves the chosen directory, or null if cancelled. */
  selectDirectory: () => Promise<string | null>;
  /** Saves text to a user-chosen file; resolves true if saved, false if cancelled. Injected by main.ts. */
  saveTextFile: (defaultName: string, contents: string) => Promise<boolean>;
  /** Opens a user-chosen text file and resolves its contents, or null if cancelled. Injected by main.ts. */
  openTextFile: () => Promise<string | null>;
  /** The app version string (Electron app.getVersion()), injected by main.ts. */
  appVersion: string;
  /** Opens a URL in the user's default browser (Electron shell.openExternal), injected by main.ts. */
  openExternal: (url: string) => Promise<void>;
  /** Fetch implementation for the update check; defaults to globalThis.fetch. Injectable for tests. */
  fetchImpl?: typeof fetch;
  /** Registry of cancellable transfers; defaults to a fresh instance. Injectable for tests. */
  transfers?: TransferRegistry;
  /** Absolute directory installers are downloaded into (app.getPath('downloads')), injected by main.ts. */
  downloadsDir?: string;
  /** Opens a downloaded file with the OS default handler (shell.openPath), injected by main.ts. */
  openPath?: (filePath: string) => Promise<void>;
  /** Applies the chosen theme to native chrome (nativeTheme.themeSource), injected by main.ts. Optional so tests/headless can omit it. */
  applyTheme?: (theme: AppSettings['theme']) => void;
}

interface Sender {
  send(channel: string, payload: unknown): void;
  isDestroyed?(): boolean;
}

/** Best-effort one-way send: never throws (e.g. window closed mid-transfer). */
function safeSend(sender: Sender, channel: string, payload: unknown): void {
  try {
    if (sender.isDestroyed?.()) return;
    sender.send(channel, payload);
  } catch {
    // progress is best-effort
  }
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

interface ConnParams {
  endpoint: string | undefined;
  forcePathStyle: boolean;
}

/**
 * The effective endpoint + addressing style for a connection: custom providers
 * use the user-supplied values; built-in providers derive them as before.
 */
type ConnInput = Pick<CreateAccountInput, 'provider' | 'region' | 'endpoint' | 'forcePathStyle'>;

function resolveConnParams(input: ConnInput): Result<ConnParams> {
  if (input.provider === 'custom') {
    const endpoint = input.endpoint?.trim();
    if (!endpoint || !isHttpUrl(endpoint)) {
      return err('InvalidEndpoint', 'A custom provider requires a valid http(s) endpoint URL');
    }
    return ok({ endpoint, forcePathStyle: input.forcePathStyle ?? true });
  }
  return ok({
    endpoint: resolveEndpoint(input.provider, input.region),
    forcePathStyle: getProvider(input.provider).forcePathStyle,
  });
}

export function registerIpc(ipcMain: IpcMainLike, deps: RegisterDeps): void {
  const isKnownProvider = (p: string) => PROVIDERS.some((x) => x.id === p);
  const clientFor = (accountId: string) => createClientForAccount(accountId, deps);
  const transfers = deps.transfers ?? new TransferRegistry();
  /** The folder of each bulk download that left failed files, by task id, so its retry writes there too. */
  const retryDirs = new Map<string, string>();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const h = <T>(channel: string, fn: (...args: any[]) => Promise<Result<T>> | Result<T>) =>
    ipcMain.handle(channel, async (_e, ...args) => {
      try {
        return await fn(...args);
      } catch (e) {
        return toErr(e);
      }
    });

  h(CH.accountsList, () => ok(deps.accounts.list()));

  h(CH.encryptionAvailable, () => ok(deps.crypto.isEncryptionAvailable()));

  h(CH.openExternal, async (url: string) => {
    if (!isHttpUrl(url)) return err('InvalidUrl', 'Only http(s) URLs can be opened externally');
    await deps.openExternal(url);
    return ok(true as const);
  });

  h(CH.accountsCreate, (input: CreateAccountInput) => {
    if (!isKnownProvider(input.provider)) {
      return err('InvalidProvider', `Unknown provider: ${input.provider}`);
    }
    const params = resolveConnParams(input);
    if (!params.ok) return params;
    const account = deps.db.transaction(() => {
      const created = deps.accounts.create({
        label: input.label,
        provider: input.provider,
        endpoint: params.data.endpoint,
        region: input.region,
        accessKeyId: input.accessKeyId,
        forcePathStyle: params.data.forcePathStyle,
      });
      deps.secrets.set(created.id, input.secretAccessKey);
      return created;
    })();
    return ok(account);
  });

  h(CH.accountsUpdate, (input: UpdateAccountInput) => {
    if (!isKnownProvider(input.provider)) {
      return err('InvalidProvider', `Unknown provider: ${input.provider}`);
    }
    if (!deps.accounts.get(input.id)) {
      return err('AccountNotFound', `Unknown account: ${input.id}`);
    }
    const params = resolveConnParams(input);
    if (!params.ok) return params;
    const account = deps.db.transaction(() => {
      const updated = deps.accounts.update(input.id, {
        label: input.label,
        provider: input.provider,
        endpoint: params.data.endpoint,
        region: input.region,
        accessKeyId: input.accessKeyId,
        forcePathStyle: params.data.forcePathStyle,
      });
      if (input.secretAccessKey) {
        deps.secrets.set(input.id, input.secretAccessKey);
      }
      return updated;
    })();
    return ok(account);
  });

  h(CH.accountsRemove, (id: string) => {
    deps.secrets.remove(id);
    deps.accounts.remove(id);
    return ok(true as const);
  });

  h(CH.accountsTest, async (input: TestAccountInput) => {
    if (!isKnownProvider(input.provider)) {
      return err('InvalidProvider', `Unknown provider: ${input.provider}`);
    }
    const params = resolveConnParams(input);
    if (!params.ok) return params;
    const secretAccessKey =
      input.secretAccessKey || (input.id ? deps.secrets.get(input.id) : undefined);
    if (!secretAccessKey) {
      return err('MissingSecret', 'A secret access key is required to test the connection');
    }
    const client = createClient({
      provider: input.provider,
      region: input.region,
      endpoint: params.data.endpoint,
      forcePathStyle: params.data.forcePathStyle,
      accessKeyId: input.accessKeyId,
      secretAccessKey,
    });
    const r = await listBuckets(client);
    return r.ok ? ok(true as const) : err(r.error.code, r.error.message);
  });

  h(CH.accountsExport, (a: { accountIds: string[]; password?: string }) => {
    const accounts: ExportAccount[] = [];
    for (const id of a.accountIds) {
      const acc = deps.accounts.get(id);
      if (!acc) continue;
      const secret = deps.secrets.get(id);
      if (secret === undefined) {
        return err('SecretUnavailable', `Cannot read the secret for account "${acc.label}".`);
      }
      accounts.push({
        label: acc.label,
        provider: acc.provider,
        region: acc.region,
        accessKeyId: acc.accessKeyId,
        secretAccessKey: secret,
        endpoint: acc.endpoint,
        forcePathStyle: acc.forcePathStyle,
      });
    }
    if (accounts.length === 0) return err('NothingToExport', 'No accounts to export.');
    return ok(exportAccounts(accounts, a.password));
  });

  h(CH.accountsImport, (a: { blob: string; password?: string; onDuplicate?: 'skip' | 'copy' | 'replace' }) => {
    let parsed: ExportAccount[];
    try {
      parsed = importAccounts(a.blob, a.password);
    } catch (e) {
      if (e instanceof TransferError) return err(e.code, e.message);
      throw e;
    }
    const resolved: { acc: ExportAccount; params: ConnParams }[] = [];
    for (const acc of parsed) {
      if (!isKnownProvider(acc.provider)) {
        return err('InvalidProvider', `Unknown provider: ${acc.provider}`);
      }
      const params = resolveConnParams(acc);
      if (!params.ok) return params;
      resolved.push({ acc, params: params.data });
    }
    const mode = a.onDuplicate ?? 'copy';
    const existing = deps.accounts.list();
    const result = deps.db.transaction(() => {
      const out: Account[] = [];
      for (const { acc, params } of resolved) {
        const dup = existing.find((e) => e.label === acc.label);
        const fields = {
          label: acc.label,
          provider: acc.provider,
          endpoint: params.endpoint,
          region: acc.region,
          accessKeyId: acc.accessKeyId,
          forcePathStyle: params.forcePathStyle,
        };
        if (dup && mode === 'skip') {
          continue;
        }
        if (dup && mode === 'replace') {
          const updated = deps.accounts.update(dup.id, fields);
          deps.secrets.set(dup.id, acc.secretAccessKey);
          out.push(updated);
        } else {
          const a2 = deps.accounts.create(fields);
          deps.secrets.set(a2.id, acc.secretAccessKey);
          out.push(a2);
        }
      }
      return out;
    })();
    return ok(result);
  });

  h(CH.accountsImportPreview, (a: { blob: string; password?: string }): Result<ImportPreview> => {
    let encrypted: boolean;
    try {
      encrypted = peekEnvelope(a.blob).encrypted;
    } catch (e) {
      if (e instanceof TransferError) return err(e.code, e.message);
      throw e;
    }
    if (encrypted && !a.password) {
      return ok({ encrypted: true, accounts: null });
    }
    let parsed: ExportAccount[];
    try {
      parsed = importAccounts(a.blob, a.password);
    } catch (e) {
      if (e instanceof TransferError) return err(e.code, e.message);
      throw e;
    }
    return ok({ encrypted, accounts: parsed.map((acc) => ({ label: acc.label, provider: acc.provider })) });
  });

  h(CH.listBuckets, (accountId: string) => listBuckets(clientFor(accountId)));

  h(CH.createBucket, (a: { accountId: string; bucket: string; objectLock: boolean; versioning: boolean }) => {
    const account = deps.accounts.get(a.accountId);
    if (!account) return err('AccountNotFound', `Unknown account: ${a.accountId}`);
    const locationConstraint = bucketLocationConstraint(account.provider as ProviderId, account.region);
    return createBucket(clientFor(a.accountId), {
      bucket: a.bucket, objectLock: a.objectLock, versioning: a.versioning, locationConstraint,
    });
  });

  h(CH.listObjects, (a: { accountId: string; bucket: string; prefix: string; continuationToken?: string }) =>
    listObjects(clientFor(a.accountId), { bucket: a.bucket, prefix: a.prefix, continuationToken: a.continuationToken }),
  );

  h(CH.headObject, (a: { accountId: string; bucket: string; key: string }) =>
    headObject(clientFor(a.accountId), { bucket: a.bucket, key: a.key }),
  );

  h(CH.objectVisibility, (a: { accountId: string; bucket: string; key: string }) =>
    getObjectVisibility(clientFor(a.accountId), { bucket: a.bucket, key: a.key }),
  );

  h(CH.getObjectAcl, (a: { accountId: string; bucket: string; key: string }) =>
    getObjectAcl(clientFor(a.accountId), { bucket: a.bucket, key: a.key }),
  );
  h(CH.putObjectAcl, (a: { accountId: string; bucket: string; key: string; acl: ObjectAcl }) =>
    putObjectAcl(clientFor(a.accountId), { bucket: a.bucket, key: a.key, acl: a.acl }),
  );

  h(CH.setObjectVisibility, (a: { accountId: string; bucket: string; key: string; visibility: 'public' | 'private' }) =>
    setObjectVisibility(clientFor(a.accountId), { bucket: a.bucket, key: a.key, visibility: a.visibility }),
  );

  h(CH.getEditableMetadata, (a: { accountId: string; bucket: string; key: string }) =>
    getEditableMetadata(clientFor(a.accountId), { bucket: a.bucket, key: a.key }),
  );
  h(CH.updateObjectMetadata, (a: { accountId: string; bucket: string; key: string; contentType: string | null; cacheControl: string | null; contentDisposition: string | null; metadata: Record<string, string> }) =>
    updateObjectMetadata(clientFor(a.accountId), { bucket: a.bucket, key: a.key, contentType: a.contentType, cacheControl: a.cacheControl, contentDisposition: a.contentDisposition, metadata: a.metadata }),
  );

  h(CH.presignGet, (a: { accountId: string; bucket: string; key: string; expiresIn: number; versionId?: string }) =>
    presignGetUrl(clientFor(a.accountId), { bucket: a.bucket, key: a.key, expiresIn: a.expiresIn, versionId: a.versionId }),
  );

  h(CH.presignPut, (a: { accountId: string; bucket: string; key: string; expiresIn: number }) =>
    presignPutUrl(clientFor(a.accountId), { bucket: a.bucket, key: a.key, expiresIn: a.expiresIn }),
  );

  h(CH.deleteObject, (a: { accountId: string; bucket: string; key: string }) =>
    deleteObject(clientFor(a.accountId), { bucket: a.bucket, key: a.key }),
  );

  h(CH.deleteFolder, (a: { accountId: string; bucket: string; prefix: string }) =>
    deleteFolder(clientFor(a.accountId), { bucket: a.bucket, prefix: a.prefix }),
  );

  ipcMain.handle(CH.uploadObject, async (event, ...args) => {
    const a = args[0] as {
      accountId: string; bucket: string; key: string; filePath: string; contentType?: string; uploadId: string;
    };
    const sender = (event as { sender: Sender }).sender;
    const started = transfers.tryStart(a.uploadId);
    if (!started.ok) return started;
    const signal = started.data;
    try {
      return await uploadObject(clientFor(a.accountId), {
        bucket: a.bucket,
        key: a.key,
        filePath: a.filePath,
        contentType: a.contentType,
        signal,
        onProgress: (loaded, total) =>
          safeSend(sender, UPLOAD_PROGRESS_CHANNEL, { uploadId: a.uploadId, loaded, total: total ?? null }),
      });
    } catch (e) {
      return toErr(e);
    } finally {
      transfers.finish(a.uploadId);
    }
  });

  h(CH.transferCancel, (a: { taskId: string }) => ok({ cancelled: transfers.cancel(a.taskId) }));

  ipcMain.handle(CH.downloadObject, async (event, ...args) => {
    const a = args[0] as { accountId: string; bucket: string; key: string; versionId?: string; taskId: string };
    const sender = (event as { sender: Sender }).sender;
    const started = transfers.tryStart(a.taskId);
    if (!started.ok) return started;
    const signal = started.data;
    try {
      const dest = await deps.saveDialog(basename(a.key));
      if (!dest) return ok({ path: null as string | null });
      const r = await downloadObject(clientFor(a.accountId), {
        bucket: a.bucket,
        key: a.key,
        destPath: dest,
        versionId: a.versionId,
        signal,
        onProgress: (loaded, total) => safeSend(sender, DOWNLOAD_PROGRESS_CHANNEL, { taskId: a.taskId, loaded, total }),
      });
      return r.ok ? ok({ path: dest as string | null }) : r;
    } catch (e) {
      return toErr(e);
    } finally {
      transfers.finish(a.taskId);
    }
  });

  ipcMain.handle(CH.downloadMany, async (event, ...args) => {
    const a = args[0] as {
      accountId: string; bucket: string; basePrefix: string; items: { key: string; kind: 'folder' | 'object'; size?: number }[];
      conflict: ConflictPolicy; taskId: string; retryOf?: string;
    };
    const sender = (event as { sender: Sender }).sender;
    if (!CONFLICT_POLICIES.includes(a.conflict)) {
      return err('InvalidArgument', `Unknown conflict policy: ${String(a.conflict)}`);
    }
    try {
      // A retry names the earlier run, never a path: only a folder the user chose is ever written to.
      const remembered = a.retryOf === undefined ? undefined : retryDirs.get(a.retryOf);
      if (a.retryOf !== undefined) retryDirs.delete(a.retryOf);
      const dir = remembered ?? (await deps.selectDirectory());
      if (!dir) {
        return ok({ dir: null as string | null, count: 0, skipped: [] as string[], failed: [] as string[], conflicts: [] as string[] });
      }
      const started = transfers.tryStart(a.taskId);
      if (!started.ok) return started;
      const signal = started.data;
      try {
        const r = await bulkDownload(clientFor(a.accountId), {
          bucket: a.bucket,
          basePrefix: a.basePrefix,
          items: a.items,
          conflict: a.conflict,
          destDir: dir,
          signal,
          onProgress: (p) => safeSend(sender, DOWNLOAD_PROGRESS_CHANNEL, { taskId: a.taskId, ...p }),
        });
        if (r.ok && r.data.failed.length > 0) retryDirs.set(a.taskId, dir);
        return r.ok ? ok({ dir: dir as string | null, ...r.data }) : r;
      } finally {
        transfers.finish(a.taskId);
      }
    } catch (e) {
      return toErr(e);
    }
  });

  h(CH.getBucketCors, (a: { accountId: string; bucket: string }) =>
    getBucketCors(clientFor(a.accountId), a.bucket),
  );

  h(CH.putBucketCors, (a: { accountId: string; bucket: string; rules: CorsRule[] }) =>
    putBucketCors(clientFor(a.accountId), a.bucket, a.rules),
  );

  h(CH.deleteBucketCors, (a: { accountId: string; bucket: string }) =>
    deleteBucketCors(clientFor(a.accountId), a.bucket),
  );

  h(CH.getBucketVersioning, (a: { accountId: string; bucket: string }) =>
    getBucketVersioning(clientFor(a.accountId), a.bucket),
  );

  h(CH.putBucketVersioning, (a: { accountId: string; bucket: string; enabled: boolean }) =>
    putBucketVersioning(clientFor(a.accountId), a.bucket, a.enabled),
  );

  h(CH.listObjectVersions, (a: { accountId: string; bucket: string; key: string }) =>
    listObjectVersions(clientFor(a.accountId), { bucket: a.bucket, key: a.key }),
  );

  h(CH.restoreObjectVersion, (a: { accountId: string; bucket: string; key: string; versionId: string }) =>
    restoreObjectVersion(clientFor(a.accountId), { bucket: a.bucket, key: a.key, versionId: a.versionId }),
  );

  h(CH.deleteObjectVersion, (a: { accountId: string; bucket: string; key: string; versionId: string }) =>
    deleteObjectVersion(clientFor(a.accountId), { bucket: a.bucket, key: a.key, versionId: a.versionId }),
  );

  h(CH.removeDeleteMarker, (a: { accountId: string; bucket: string; key: string; versionId: string }) =>
    removeDeleteMarker(clientFor(a.accountId), { bucket: a.bucket, key: a.key, versionId: a.versionId }),
  );

  h(CH.getObjectLockConfig, (a: { accountId: string; bucket: string }) =>
    getObjectLockConfig(clientFor(a.accountId), a.bucket),
  );

  h(CH.putObjectLockConfig, (a: { accountId: string; bucket: string; retention: DefaultRetention | null }) =>
    putObjectLockConfig(clientFor(a.accountId), a.bucket, a.retention),
  );

  h(CH.getObjectRetention, (a: { accountId: string; bucket: string; key: string }) =>
    getObjectRetention(clientFor(a.accountId), { bucket: a.bucket, key: a.key }),
  );
  h(CH.putObjectRetention, (a: { accountId: string; bucket: string; key: string; retainUntil: string }) =>
    putObjectRetention(clientFor(a.accountId), { bucket: a.bucket, key: a.key, retainUntil: a.retainUntil }),
  );
  h(CH.getObjectLegalHold, (a: { accountId: string; bucket: string; key: string }) =>
    getObjectLegalHold(clientFor(a.accountId), { bucket: a.bucket, key: a.key }),
  );
  h(CH.putObjectLegalHold, (a: { accountId: string; bucket: string; key: string; status: LegalHoldStatus }) =>
    putObjectLegalHold(clientFor(a.accountId), { bucket: a.bucket, key: a.key, status: a.status }),
  );

  h(CH.createFolder, (a: { accountId: string; bucket: string; prefix: string; name: string }) =>
    createFolder(clientFor(a.accountId), { bucket: a.bucket, prefix: a.prefix, name: a.name }),
  );

  h(CH.moveObject, (a: { accountId: string; bucket: string; sourceKey: string; destKey: string }) =>
    moveObject(clientFor(a.accountId), { bucket: a.bucket, sourceKey: a.sourceKey, destKey: a.destKey }),
  );

  h(CH.moveFolder, (a: { accountId: string; bucket: string; sourcePrefix: string; destPrefix: string }) =>
    moveFolder(clientFor(a.accountId), { bucket: a.bucket, sourcePrefix: a.sourcePrefix, destPrefix: a.destPrefix }),
  );

  // One sync run at a time (bucket or local); a new run supersedes the previous one.
  // Cancel is by run id so a stale cancel can never hit a newer run.
  let activeSync: { runId: string; controller: AbortController } | null = null;
  const claimSyncSlot = (runId: string): AbortController => {
    const controller = new AbortController();
    activeSync?.controller.abort();
    activeSync = { runId, controller };
    return controller;
  };
  const releaseSyncSlot = (controller: AbortController): void => {
    if (activeSync?.controller === controller) activeSync = null;
  };

  h(CH.syncPlan, (a: { source: Endpoint; dest: Endpoint }) =>
    planSync(clientFor(a.source.accountId), clientFor(a.dest.accountId), a.source, a.dest),
  );

  ipcMain.handle(CH.syncRun, async (event, ...args) => {
    const a = args[0] as { source: Endpoint; dest: Endpoint; runId: string };
    const sender = (event as { sender: Sender }).sender;
    const controller = claimSyncSlot(a.runId);
    try {
      return await runSync(clientFor(a.source.accountId), clientFor(a.dest.accountId), a.source, a.dest, {
        sameAccount: a.source.accountId === a.dest.accountId,
        signal: controller.signal,
        onProgress: (p) => safeSend(sender, SYNC_PROGRESS_CHANNEL, { ...p, runId: a.runId }),
      });
    } catch (e) {
      return toErr(e);
    } finally {
      releaseSyncSlot(controller);
    }
  });

  h(CH.syncCancel, (a: { runId: string }) => {
    if (activeSync?.runId !== a.runId) return ok({ cancelled: false });
    activeSync.controller.abort();
    return ok({ cancelled: true });
  });

  h(CH.localSyncPlan, (a: LocalSyncArgs) => planLocalSync(clientFor(a.remote.accountId), a));

  ipcMain.handle(CH.localSyncRun, async (event, ...args) => {
    const a = args[0] as LocalSyncArgs & { runId: string };
    const sender = (event as { sender: Sender }).sender;
    const controller = claimSyncSlot(a.runId);
    try {
      return await runLocalSync(clientFor(a.remote.accountId), a, {
        signal: controller.signal,
        onProgress: (p) => safeSend(sender, SYNC_PROGRESS_CHANNEL, { ...p, runId: a.runId }),
      });
    } catch (e) {
      return toErr(e);
    } finally {
      releaseSyncSlot(controller);
    }
  });

  h(CH.selectDirectory, async () => ok(await deps.selectDirectory()));

  h(CH.getSettings, () => ok(readSettings(deps.settings)));
  h(CH.setSettings, (patch: Partial<AppSettings>) => {
    const next = writeSettings(deps.settings, patch);
    deps.applyTheme?.(next.theme);
    return ok(next);
  });
  h(CH.getAppInfo, () =>
    ok({
      version: deps.appVersion,
      encryptionAvailable: deps.crypto.isEncryptionAvailable(),
      accountCount: deps.accounts.list().length,
    }),
  );

  h(CH.saveTextFile, async (a: { defaultName: string; contents: string }) => {
    const saved = await deps.saveTextFile(a.defaultName, a.contents);
    return ok({ saved });
  });

  h(CH.openTextFile, async () => ok(await deps.openTextFile()));

  h(CH.checkForUpdate, () =>
    checkForUpdate({ fetchImpl: deps.fetchImpl ?? globalThis.fetch, currentVersion: deps.appVersion }),
  );

  h(CH.downloadUpdate, async ({ url, fileName }: { url: string; fileName: string }) => {
    if (!deps.downloadsDir || !deps.openPath) {
      return err('UpdateDownloadFailed', 'Downloading updates is not available in this environment');
    }
    const res = await downloadInstaller({
      url,
      fileName,
      destDir: deps.downloadsDir,
      fetchImpl: deps.fetchImpl ?? globalThis.fetch,
    });
    if (!res.ok) return res;
    await deps.openPath(res.data.path);
    return res;
  });
}
