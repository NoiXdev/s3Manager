import { describe, it, expect, beforeEach } from 'vitest';
import { mockClient } from 'aws-sdk-client-mock';
import { S3Client, ListBucketsCommand, GetObjectCommand, GetBucketCorsCommand, GetObjectLockConfigurationCommand, ListObjectsV2Command, PutObjectAclCommand, GetObjectRetentionCommand, PutObjectLegalHoldCommand, GetObjectAclCommand, HeadObjectCommand, CopyObjectCommand, CreateBucketCommand, GetBucketVersioningCommand, PutBucketVersioningCommand, ListObjectVersionsCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { writeFileSync, mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { Readable } from 'node:stream';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { vi } from 'vitest';
import { registerIpc, type IpcMainLike } from './register';
import { CH, UPLOAD_PROGRESS_CHANNEL, DOWNLOAD_PROGRESS_CHANNEL, SYNC_PROGRESS_CHANNEL } from './channels';
import { openDatabase } from '../storage/db';
import { createAccountsRepo } from '../storage/accountsRepo';
import { createSecretsStore, type Crypto } from '../storage/secrets';
import { createSettingsRepo } from '../storage/settingsRepo';

const s3Mock = mockClient(S3Client);
beforeEach(() => s3Mock.reset());

const fakeCrypto: Crypto = {
  isEncryptionAvailable: () => true,
  encryptString: (s) => Buffer.from(s),
  decryptString: (b) => b.toString('utf8'),
};

function buildHarness(overrides: Record<string, unknown> = {}, senderExtra: Record<string, unknown> = {}) {
  const handlers = new Map<string, (...a: unknown[]) => unknown>();
  const progressEvents: { channel: string; payload: unknown }[] = [];
  const ipcMain: IpcMainLike = {
    handle: (channel, listener) =>
      handlers.set(channel, (...a) =>
        listener({ sender: { send: (c: string, p: unknown) => progressEvents.push({ channel: c, payload: p }), ...senderExtra } }, ...a),
      ),
  };
  const db = openDatabase(':memory:');
  const deps = {
    accounts: createAccountsRepo(db),
    secrets: createSecretsStore(db, fakeCrypto),
    settings: createSettingsRepo(db),
    crypto: fakeCrypto,
    db,
    saveDialog: vi.fn().mockResolvedValue(null),
    selectDirectory: vi.fn().mockResolvedValue('/picked/dir'),
    saveTextFile: vi.fn().mockResolvedValue(false),
    openTextFile: vi.fn().mockResolvedValue(null),
    appVersion: '1.2.3',
    openExternal: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  registerIpc(ipcMain, deps);
  return { handlers, deps, progressEvents };
}

describe('registerIpc', () => {
  it('registers a handler for every channel', () => {
    const { handlers } = buildHarness();
    for (const channel of Object.values(CH)) {
      expect(handlers.has(channel)).toBe(true);
    }
  });

  it('util:saveTextFile delegates to the injected saveTextFile helper', async () => {
    const saveTextFile = vi.fn().mockResolvedValue(true);
    const { handlers } = buildHarness({ saveTextFile });
    const res = (await handlers.get(CH.saveTextFile)!({ defaultName: 'x.txt', contents: 'hi' })) as { ok: boolean; data: { saved: boolean } };
    expect(saveTextFile).toHaveBeenCalledWith('x.txt', 'hi');
    expect(res).toEqual({ ok: true, data: { saved: true } });
  });

  it('util:openTextFile delegates to the injected openTextFile helper', async () => {
    const openTextFile = vi.fn().mockResolvedValue('file-contents');
    const { handlers } = buildHarness({ openTextFile });
    const res = (await handlers.get(CH.openTextFile)!()) as { ok: boolean; data: string | null };
    expect(openTextFile).toHaveBeenCalledTimes(1);
    expect(res).toEqual({ ok: true, data: 'file-contents' });
  });

  it('shell:openExternal opens http(s) urls', async () => {
    const { handlers, deps } = buildHarness();
    const res = await handlers.get(CH.openExternal)!('https://github.com/facebook/react');
    expect(res).toEqual({ ok: true, data: true });
    expect(deps.openExternal).toHaveBeenCalledWith('https://github.com/facebook/react');
  });

  it('shell:openExternal rejects non-http schemes', async () => {
    const { handlers, deps } = buildHarness();
    const res = (await handlers.get(CH.openExternal)!('file:///etc/passwd')) as { ok: boolean };
    expect(res.ok).toBe(false);
    expect(deps.openExternal).not.toHaveBeenCalled();
  });

  it('accounts:create stores account + secret and returns the account', async () => {
    const { handlers, deps } = buildHarness();
    const res = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { ok: boolean; data: { id: string } };
    expect(res.ok).toBe(true);
    expect(deps.accounts.list()).toHaveLength(1);
    expect(deps.secrets.get(res.data.id)).toBe('SK');
  });

  it('accounts:update changes fields and keeps the secret when none is given', async () => {
    const { handlers, deps } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };

    const res = (await handlers.get(CH.accountsUpdate)!({
      id: created.data.id, label: 'AWS renamed', provider: 'amazon-s3',
      region: 'us-east-1', accessKeyId: 'AK2',
    })) as { ok: boolean; data: { label: string; region: string } };

    expect(res.ok).toBe(true);
    expect(res.data.label).toBe('AWS renamed');
    expect(deps.accounts.get(created.data.id)?.region).toBe('us-east-1');
    expect(deps.secrets.get(created.data.id)).toBe('SK'); // unchanged
  });

  it('accounts:update replaces the secret when one is provided', async () => {
    const { handlers, deps } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };

    await handlers.get(CH.accountsUpdate)!({
      id: created.data.id, label: 'AWS', provider: 'amazon-s3',
      region: 'eu-central-1', accessKeyId: 'AK', secretAccessKey: 'NEWSECRET',
    });

    expect(deps.secrets.get(created.data.id)).toBe('NEWSECRET');
  });

  it('accounts:update rejects an unknown provider', async () => {
    const { handlers } = buildHarness();
    const res = (await handlers.get(CH.accountsUpdate)!({
      id: 'x', label: 'L', provider: 'nope', region: 'r', accessKeyId: 'AK',
    })) as { ok: boolean; error: { code: string } };
    expect(res.ok).toBe(false);
    expect(res.error.code).toBe('InvalidProvider');
  });

  it('accounts:update keeps the stored secret when given an empty-string secret', async () => {
    const { handlers, deps } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };

    await handlers.get(CH.accountsUpdate)!({
      id: created.data.id, label: 'AWS', provider: 'amazon-s3',
      region: 'eu-central-1', accessKeyId: 'AK', secretAccessKey: '',
    });

    expect(deps.secrets.get(created.data.id)).toBe('SK'); // empty string does not overwrite
  });

  it('accounts:update returns AccountNotFound for an unknown id', async () => {
    const { handlers } = buildHarness();
    const res = (await handlers.get(CH.accountsUpdate)!({
      id: 'missing', label: 'L', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'AK',
    })) as { ok: boolean; error: { code: string } };
    expect(res.ok).toBe(false);
    expect(res.error.code).toBe('AccountNotFound');
  });

  it('accounts:update re-resolves endpoint and forcePathStyle on a provider switch', async () => {
    const { handlers, deps } = buildHarness();
    // start as a custom provider with an explicit endpoint + path-style
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'MinIO', provider: 'custom', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
      endpoint: 'https://minio.example.com:9000', forcePathStyle: true,
    })) as { data: { id: string; endpoint?: string; forcePathStyle: boolean } };
    expect(created.data.endpoint).toBe('https://minio.example.com:9000');
    expect(created.data.forcePathStyle).toBe(true);

    // switch to amazon-s3: endpoint should be cleared, forcePathStyle reset to the provider default (false)
    const updated = (await handlers.get(CH.accountsUpdate)!({
      id: created.data.id, label: 'MinIO', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK',
    })) as { ok: boolean; data: { endpoint?: string; forcePathStyle: boolean } };

    expect(updated.ok).toBe(true);
    expect(updated.data.endpoint).toBeUndefined();
    expect(updated.data.forcePathStyle).toBe(false);
    // persisted, not just returned
    const stored = deps.accounts.get(created.data.id);
    expect(stored?.endpoint).toBeUndefined();
    expect(stored?.forcePathStyle).toBe(false);
  });

  it('accounts:test uses the stored secret when given an id and no secret', async () => {
    const { handlers } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'AK', secretAccessKey: 'STORED',
    })) as { data: { id: string } };
    s3Mock.on(ListBucketsCommand).resolves({ Buckets: [] });

    const res = (await handlers.get(CH.accountsTest)!({
      id: created.data.id, label: 'AWS', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'AK',
    })) as { ok: boolean };

    expect(res.ok).toBe(true); // did not throw for a missing secret
  });

  it('accounts:create persists forcePathStyle derived from the provider', async () => {
    const { handlers, deps } = buildHarness();
    const aws = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string; forcePathStyle: boolean } };
    expect(aws.data.forcePathStyle).toBe(false);
    expect(deps.accounts.get(aws.data.id)?.forcePathStyle).toBe(false); // read back from the DB

    const hz = (await handlers.get(CH.accountsCreate)!({
      label: 'HZ', provider: 'hetzner', region: 'fsn1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string; forcePathStyle: boolean } };
    expect(hz.data.forcePathStyle).toBe(true);
    expect(deps.accounts.get(hz.data.id)?.forcePathStyle).toBe(true); // read back from the DB
  });

  it('s3:listBuckets uses the account client', async () => {
    const { handlers, deps } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    s3Mock.on(ListBucketsCommand).resolves({ Buckets: [{ Name: 'b1' }] });

    const res = (await handlers.get(CH.listBuckets)!(created.data.id)) as { ok: boolean; data: string[] };
    expect(res).toEqual({ ok: true, data: ['b1'] });
    void deps;
  });

  it('accounts:export returns a string that imports back to the account incl. secret', async () => {
    const { handlers } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'AK', secretAccessKey: 'SECRET',
    })) as { ok: true; data: { id: string } };
    const res = (await handlers.get(CH.accountsExport)!({ accountIds: [created.data.id] })) as { ok: boolean; data: string };
    expect(res.ok).toBe(true);
    const { importAccounts } = await import('../accounts/accountTransfer');
    expect(importAccounts(res.data)).toEqual([
      { label: 'AWS', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'AK', secretAccessKey: 'SECRET', endpoint: undefined, forcePathStyle: false },
    ]);
  });

  it('accounts:import creates the accounts and their secrets', async () => {
    const { exportAccounts } = await import('../accounts/accountTransfer');
    const blob = exportAccounts([
      { label: 'Imported', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'IK', secretAccessKey: 'IS' },
    ]);
    const { handlers, deps } = buildHarness();
    const res = (await handlers.get(CH.accountsImport)!({ blob })) as { ok: boolean; data: { id: string }[] };
    expect(res.ok).toBe(true);
    expect(res.data).toHaveLength(1);
    expect(deps.accounts.list().map((a) => a.label)).toContain('Imported');
    expect(deps.secrets.get(res.data[0].id)).toBe('IS');
  });

  it('accounts:import rejects an unknown provider without creating anything', async () => {
    const { exportAccounts } = await import('../accounts/accountTransfer');
    const blob = exportAccounts([
      { label: 'Bad', provider: 'not-a-provider' as never, region: 'x', accessKeyId: 'K', secretAccessKey: 'S' },
    ]);
    const { handlers, deps } = buildHarness();
    const res = (await handlers.get(CH.accountsImport)!({ blob })) as { ok: boolean };
    expect(res.ok).toBe(false);
    expect(deps.accounts.list()).toHaveLength(0);
  });

  it('accounts:importPreview returns label+provider (no secret) for a plain export', async () => {
    const { exportAccounts } = await import('../accounts/accountTransfer');
    const blob = exportAccounts([
      { label: 'AWS', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'AK', secretAccessKey: 'SECRET' },
    ]);
    const { handlers } = buildHarness();
    const res = (await handlers.get(CH.accountsImportPreview)!({ blob })) as {
      ok: boolean;
      data: { encrypted: boolean; accounts: { label: string; provider: string; secretAccessKey?: string }[] | null };
    };
    expect(res.ok).toBe(true);
    expect(res.data.encrypted).toBe(false);
    expect(res.data.accounts).toEqual([{ label: 'AWS', provider: 'amazon-s3' }]);
    expect(res.data.accounts![0]).not.toHaveProperty('secretAccessKey');
  });

  it('accounts:importPreview reports encrypted without a password and previews with one', async () => {
    const { exportAccounts } = await import('../accounts/accountTransfer');
    const blob = exportAccounts([
      { label: 'Enc', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'K', secretAccessKey: 'S' },
    ], 'pw');
    const { handlers } = buildHarness();
    const locked = (await handlers.get(CH.accountsImportPreview)!({ blob })) as { ok: boolean; data: { encrypted: boolean; accounts: unknown } };
    expect(locked).toEqual({ ok: true, data: { encrypted: true, accounts: null } });
    const opened = (await handlers.get(CH.accountsImportPreview)!({ blob, password: 'pw' })) as { ok: boolean; data: { encrypted: boolean; accounts: { label: string }[] } };
    expect(opened.ok).toBe(true);
    expect(opened.data.accounts).toEqual([{ label: 'Enc', provider: 'amazon-s3' }]);
  });

  it('accounts:importPreview errors on a wrong password', async () => {
    const { exportAccounts } = await import('../accounts/accountTransfer');
    const blob = exportAccounts([{ label: 'Enc', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'K', secretAccessKey: 'S' }], 'pw');
    const { handlers } = buildHarness();
    const res = (await handlers.get(CH.accountsImportPreview)!({ blob, password: 'WRONG' })) as { ok: boolean; error: { code: string } };
    expect(res.ok).toBe(false);
    expect(res.error.code).toBe('IncorrectPassword');
  });

  it('accounts:import skips a same-named account when onDuplicate=skip', async () => {
    const { exportAccounts } = await import('../accounts/accountTransfer');
    const { handlers, deps } = buildHarness();
    await handlers.get(CH.accountsCreate)!({ label: 'AWS', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'OLD', secretAccessKey: 'OLDS' });
    const blob = exportAccounts([
      { label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'NEW', secretAccessKey: 'NEWS' },
      { label: 'Fresh', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'FK', secretAccessKey: 'FS' },
    ]);
    const res = (await handlers.get(CH.accountsImport)!({ blob, onDuplicate: 'skip' })) as { ok: boolean; data: { label: string }[] };
    expect(res.ok).toBe(true);
    expect(res.data.map((a) => a.label)).toEqual(['Fresh']);
    expect(deps.accounts.list().filter((a) => a.label === 'AWS')).toHaveLength(1);
    expect(deps.accounts.list().find((a) => a.label === 'AWS')!.accessKeyId).toBe('OLD');
  });

  it('accounts:import creates a copy when onDuplicate=copy (default)', async () => {
    const { exportAccounts } = await import('../accounts/accountTransfer');
    const { handlers, deps } = buildHarness();
    await handlers.get(CH.accountsCreate)!({ label: 'AWS', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'OLD', secretAccessKey: 'OLDS' });
    const blob = exportAccounts([{ label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'NEW', secretAccessKey: 'NEWS' }]);
    const res = (await handlers.get(CH.accountsImport)!({ blob })) as { ok: boolean };
    expect(res.ok).toBe(true);
    expect(deps.accounts.list().filter((a) => a.label === 'AWS')).toHaveLength(2);
  });

  it('accounts:import overwrites the existing account when onDuplicate=replace', async () => {
    const { exportAccounts } = await import('../accounts/accountTransfer');
    const { handlers, deps } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({ label: 'AWS', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'OLD', secretAccessKey: 'OLDS' })) as { data: { id: string } };
    const blob = exportAccounts([{ label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'NEW', secretAccessKey: 'NEWS' }]);
    const res = (await handlers.get(CH.accountsImport)!({ blob, onDuplicate: 'replace' })) as { ok: boolean; data: { id: string }[] };
    expect(res.ok).toBe(true);
    const list = deps.accounts.list().filter((a) => a.label === 'AWS');
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(created.data.id);
    expect(list[0].accessKeyId).toBe('NEW');
    expect(deps.secrets.get(created.data.id)).toBe('NEWS');
  });

  it('accounts:create rejects an unknown provider and persists nothing', async () => {
    const { handlers, deps } = buildHarness();
    const res = (await handlers.get(CH.accountsCreate)!({
      label: 'X', provider: 'gcs', region: 'r', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { ok: boolean; error?: { code: string } };
    expect(res.ok).toBe(false);
    expect(res.error?.code).toBe('InvalidProvider');
    expect(deps.accounts.list()).toHaveLength(0);
  });

  it('accounts:create is atomic — a secret failure rolls back the account', async () => {
    const handlers = new Map<string, (...a: unknown[]) => unknown>();
    const ipcMain = { handle: (c: string, l: (e: unknown, ...a: never[]) => unknown) => handlers.set(c, (...a: unknown[]) => l({}, ...(a as never[]))) };
    const db = openDatabase(':memory:');
    const brokenCrypto = { ...fakeCrypto, isEncryptionAvailable: () => false };
    const deps = {
      accounts: createAccountsRepo(db),
      secrets: createSecretsStore(db, brokenCrypto),
      settings: createSettingsRepo(db),
      crypto: brokenCrypto,
      db,
      saveDialog: vi.fn().mockResolvedValue(null),
      selectDirectory: vi.fn().mockResolvedValue('/picked/dir'),
      saveTextFile: vi.fn().mockResolvedValue(false),
      openTextFile: vi.fn().mockResolvedValue(null),
      appVersion: '1.2.3',
      openExternal: vi.fn().mockResolvedValue(undefined),
    };
    registerIpc(ipcMain, deps);
    const res = (await handlers.get(CH.accountsCreate)!({
      label: 'X', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { ok: boolean };
    expect(res.ok).toBe(false);
    expect(deps.accounts.list()).toHaveLength(0); // rolled back
  });
});

describe('uploadObject handler progress', () => {
  it('uploads and emits a progress event carrying the uploadId', async () => {
    const { handlers, progressEvents } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    s3Mock.on(PutObjectCommand).resolves({});

    const dir = mkdtempSync(join(tmpdir(), 's3m-up-'));
    const file = join(dir, 'hello.txt');
    writeFileSync(file, 'hello world');

    const res = (await handlers.get(CH.uploadObject)!({
      accountId: created.data.id, bucket: 'b', key: 'hello.txt', filePath: file, uploadId: 'up-1',
    })) as { ok: boolean };
    expect(res.ok).toBe(true);
    expect(progressEvents.every((e) => e.channel === UPLOAD_PROGRESS_CHANNEL)).toBe(true);
    expect(progressEvents.every((e) => (e.payload as { uploadId: string }).uploadId === 'up-1')).toBe(true);
  });
});

describe('transferCancel handler', () => {
  it('cancels a running upload by its uploadId', async () => {
    const { handlers } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    s3Mock.on(PutObjectCommand).callsFake(() => new Promise(() => {}));
    const dir = mkdtempSync(join(tmpdir(), 's3m-up-'));
    const file = join(dir, 'big.txt');
    writeFileSync(file, 'x');

    const pending = handlers.get(CH.uploadObject)!({
      accountId: created.data.id, bucket: 'b', key: 'big.txt', filePath: file, uploadId: 'up-c',
    }) as Promise<{ ok: boolean; error?: { code: string } }>;
    await new Promise((r) => setTimeout(r, 20));
    const cancelled = await handlers.get(CH.transferCancel)!({ taskId: 'up-c' });
    expect(cancelled).toEqual({ ok: true, data: { cancelled: true } });
    expect(await pending).toMatchObject({ ok: false, error: { code: 'Cancelled' } });
    expect(await handlers.get(CH.transferCancel)!({ taskId: 'up-c' })).toEqual({ ok: true, data: { cancelled: false } });
  });

  it('rejects a second upload with an id that is already running, without crashing', async () => {
    const { handlers } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    s3Mock.on(PutObjectCommand).callsFake(() => new Promise(() => {}));
    const dir = mkdtempSync(join(tmpdir(), 's3m-up-'));
    const file = join(dir, 'f.txt');
    writeFileSync(file, 'x');
    const args = { accountId: created.data.id, bucket: 'b', key: 'f.txt', filePath: file, uploadId: 'dup' };
    const first = handlers.get(CH.uploadObject)!(args) as Promise<unknown>;
    await new Promise((r) => setTimeout(r, 20));
    const second = (await handlers.get(CH.uploadObject)!(args)) as { ok: boolean; error?: { code: string } };
    expect(second).toMatchObject({ ok: false, error: { code: 'TransferAlreadyRunning' } });
    await handlers.get(CH.transferCancel)!({ taskId: 'dup' });
    await first;
  });
});

describe('downloadObject handler', () => {
  it('returns { path: null } and performs no download when the save dialog is cancelled', async () => {
    const { handlers, deps } = buildHarness();
    (deps.saveDialog as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };

    const res = (await handlers.get(CH.downloadObject)!({ accountId: created.data.id, bucket: 'b', key: 'x.txt', taskId: 'd0' })) as {
      ok: boolean; data: { path: string | null };
    };
    expect(res).toEqual({ ok: true, data: { path: null } });
    expect(s3Mock.commandCalls(GetObjectCommand).length).toBe(0);
  });

  it('downloads to the chosen path when the dialog returns one', async () => {
    const { handlers, deps } = buildHarness();
    const dir = mkdtempSync(join(tmpdir(), 's3m-dl-'));
    const dest = join(dir, 'out.txt');
    (deps.saveDialog as ReturnType<typeof vi.fn>).mockResolvedValue(dest);
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from([Buffer.from('payload')]) as never });
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };

    const res = (await handlers.get(CH.downloadObject)!({ accountId: created.data.id, bucket: 'b', key: 'docs/out.txt', taskId: 'd1' })) as {
      ok: boolean; data: { path: string | null };
    };
    expect(res).toEqual({ ok: true, data: { path: dest } });
    expect(readFileSync(dest, 'utf8')).toBe('payload');
    expect(deps.saveDialog).toHaveBeenCalledWith('out.txt');
  });

  it('threads versionId into the GetObject request', async () => {
    const { handlers, deps } = buildHarness();
    const dir = mkdtempSync(join(tmpdir(), 's3m-dl-'));
    const dest = join(dir, 'v.txt');
    (deps.saveDialog as ReturnType<typeof vi.fn>).mockResolvedValue(dest);
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from([Buffer.from('old')]) as never });
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };

    const res = (await handlers.get(CH.downloadObject)!({
      accountId: created.data.id, bucket: 'b', key: 'v.txt', versionId: 'v7', taskId: 'd2',
    })) as { ok: boolean };
    expect(res.ok).toBe(true);
    expect(s3Mock.commandCalls(GetObjectCommand)[0].args[0].input).toMatchObject({ Key: 'v.txt', VersionId: 'v7' });
  });

  it('emits download progress events carrying the taskId', async () => {
    const { handlers, deps, progressEvents } = buildHarness();
    const dest = join(mkdtempSync(join(tmpdir(), 's3m-dl-')), 'p.txt');
    (deps.saveDialog as ReturnType<typeof vi.fn>).mockResolvedValue(dest);
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from([Buffer.from('abc')]) as never, ContentLength: 3 });
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    await handlers.get(CH.downloadObject)!({ accountId: created.data.id, bucket: 'b', key: 'p.txt', taskId: 'dp' });
    expect(progressEvents.length).toBeGreaterThan(0);
    expect(progressEvents.every((e) => e.channel === DOWNLOAD_PROGRESS_CHANNEL)).toBe(true);
    expect(progressEvents.at(-1)!.payload).toEqual({ taskId: 'dp', loaded: 3, total: 3 });
  });

  it('cancels a running download by taskId and leaves no file; rejects a duplicate id', async () => {
    const { handlers, deps } = buildHarness();
    const dest = join(mkdtempSync(join(tmpdir(), 's3m-dl-')), 'c.txt');
    (deps.saveDialog as ReturnType<typeof vi.fn>).mockResolvedValue(dest);
    const body = new Readable({ read() {} });
    body.push(Buffer.from('a')); // then stalls: never ends
    s3Mock.on(GetObjectCommand).resolves({ Body: body as never, ContentLength: 10 });
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    const args = { accountId: created.data.id, bucket: 'b', key: 'c.txt', taskId: 'dc' };
    const pending = handlers.get(CH.downloadObject)!(args) as Promise<unknown>;
    await new Promise((r) => setTimeout(r, 30));
    expect(await handlers.get(CH.downloadObject)!(args)).toMatchObject({ ok: false, error: { code: 'TransferAlreadyRunning' } });
    expect(await handlers.get(CH.transferCancel)!({ taskId: 'dc' })).toEqual({ ok: true, data: { cancelled: true } });
    expect(await pending).toMatchObject({ ok: false, error: { code: 'Cancelled' } });
    expect(existsSync(dest)).toBe(false);
  });
  it('still completes and sends nothing when the sender is destroyed', async () => {
    const { handlers, deps, progressEvents } = buildHarness({}, { isDestroyed: () => true });
    const dest = join(mkdtempSync(join(tmpdir(), 's3m-dl-')), 'd.txt');
    (deps.saveDialog as ReturnType<typeof vi.fn>).mockResolvedValue(dest);
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from([Buffer.from('abc')]) as never, ContentLength: 3 });
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    const res = (await handlers.get(CH.downloadObject)!({ accountId: created.data.id, bucket: 'b', key: 'd.txt', taskId: 'dd' })) as { ok: boolean };
    expect(res.ok).toBe(true);
    expect(progressEvents).toHaveLength(0);
    expect(readFileSync(dest, 'utf8')).toBe('abc');
  });

  it('still completes when sender.send throws', async () => {
    const { handlers, deps } = buildHarness({}, { send: () => { throw new Error('Object has been destroyed'); } });
    const dest = join(mkdtempSync(join(tmpdir(), 's3m-dl-')), 't.txt');
    (deps.saveDialog as ReturnType<typeof vi.fn>).mockResolvedValue(dest);
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from([Buffer.from('abc')]) as never, ContentLength: 3 });
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    const res = (await handlers.get(CH.downloadObject)!({ accountId: created.data.id, bucket: 'b', key: 't.txt', taskId: 'dt' })) as { ok: boolean };
    expect(res.ok).toBe(true);
    expect(readFileSync(dest, 'utf8')).toBe('abc');
  });
});

describe('CORS handlers', () => {
  it('s3:getBucketCors returns the bucket rules via the account client', async () => {
    const { handlers } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    s3Mock.on(GetBucketCorsCommand).resolves({
      CORSRules: [{ AllowedMethods: ['GET'], AllowedOrigins: ['*'] }],
    });

    const res = (await handlers.get(CH.getBucketCors)!({ accountId: created.data.id, bucket: 'b' })) as {
      ok: boolean; data: { allowedMethods: string[] }[];
    };
    expect(res.ok).toBe(true);
    expect(res.data[0].allowedMethods).toEqual(['GET']);
  });
});

describe('Object Lock handlers', () => {
  it('s3:getObjectLockConfig returns the bucket lock status via the account client', async () => {
    const { handlers } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    s3Mock.on(GetObjectLockConfigurationCommand).resolves({
      ObjectLockConfiguration: { ObjectLockEnabled: 'Enabled', Rule: { DefaultRetention: { Mode: 'GOVERNANCE', Days: 30 } } },
    });

    const res = (await handlers.get(CH.getObjectLockConfig)!({ accountId: created.data.id, bucket: 'b' })) as {
      ok: boolean; data: { enabled: boolean; defaultRetention: { days: number | null } | null };
    };
    expect(res.ok).toBe(true);
    expect(res.data.enabled).toBe(true);
    expect(res.data.defaultRetention?.days).toBe(30);
  });
});

describe('transfer handlers', () => {
  it('s3:createFolder creates the folder marker via the account client', async () => {
    const { handlers } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    s3Mock.on(PutObjectCommand).resolves({});
    const res = (await handlers.get(CH.createFolder)!({ accountId: created.data.id, bucket: 'b', prefix: 'p/', name: 'new' })) as {
      ok: boolean; data: { key: string };
    };
    expect(res).toEqual({ ok: true, data: { key: 'p/new/' } });
  });
});

describe('sync handlers', () => {
  it('sync:plan diffs source vs destination via the account clients', async () => {
    const { handlers } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    s3Mock.on(ListObjectsV2Command, { Bucket: 'b', Prefix: 'a/' }).resolves({ Contents: [{ Key: 'a/one.txt', Size: 10 }] });
    s3Mock.on(ListObjectsV2Command, { Bucket: 'b', Prefix: 'dst/' }).resolves({ Contents: [] });

    const res = (await handlers.get(CH.syncPlan)!({
      source: { accountId: created.data.id, bucket: 'b', prefix: 'a/' },
      dest: { accountId: created.data.id, bucket: 'b', prefix: 'dst/' },
    })) as { ok: boolean; data: { toCopy: number; bytesToCopy: number } };
    expect(res.ok).toBe(true);
    expect(res.data.toCopy).toBe(1);
    expect(res.data.bytesToCopy).toBe(10);
  });

  it('sync:cancel returns cancelled: false when nothing is running', async () => {
    const { handlers } = buildHarness();
    const res = await handlers.get(CH.syncCancel)!({ runId: 'x' });
    expect(res).toEqual({ ok: true, data: { cancelled: false } });
  });
});

describe('local sync handlers', () => {
  it('sync:localPlan diffs a local directory against the bucket', async () => {
    const { handlers } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    const dir = mkdtempSync(join(tmpdir(), 's3m-lp-'));
    writeFileSync(join(dir, 'a.txt'), 'hello');
    s3Mock.on(ListObjectsV2Command).resolves({ Contents: [] });

    const res = (await handlers.get(CH.localSyncPlan)!({
      direction: 'upload', localPath: dir, remote: { accountId: created.data.id, bucket: 'b', prefix: '' },
    })) as { ok: boolean; data: { toCopy: number } };
    expect(res.ok).toBe(true);
    expect(res.data.toCopy).toBe(1);
  });

  it('sync:selectDirectory returns the chosen path from the dialog dep', async () => {
    const { handlers } = buildHarness();
    const res = (await handlers.get(CH.selectDirectory)!()) as { ok: boolean; data: string | null };
    expect(res).toEqual({ ok: true, data: '/picked/dir' });
  });

  it('sync:localRun uploads the local dir and emits progress on the sync channel', async () => {
    const { handlers, progressEvents } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    const dir = mkdtempSync(join(tmpdir(), 's3m-lr-'));
    writeFileSync(join(dir, 'a.txt'), 'hello');
    s3Mock.on(ListObjectsV2Command).resolves({ Contents: [] });
    s3Mock.on(PutObjectCommand).resolves({});

    const res = (await handlers.get(CH.localSyncRun)!({
      direction: 'upload', localPath: dir, remote: { accountId: created.data.id, bucket: 'b', prefix: '' },
    })) as { ok: boolean; data: { copied: number } };
    expect(res.ok).toBe(true);
    expect(res.data.copied).toBe(1);
    expect(progressEvents.some((e) => e.channel === SYNC_PROGRESS_CHANNEL)).toBe(true);
  });
});

describe('presignPut handler', () => {
  it('s3:presignPut returns a signed upload URL via the account client', async () => {
    const { handlers } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };

    const res = (await handlers.get(CH.presignPut)!({
      accountId: created.data.id, bucket: 'b', key: 'k.txt', expiresIn: 86400,
    })) as { ok: boolean; data: string };
    expect(res.ok).toBe(true);
    expect(res.data).toMatch(/^https:\/\//);
    expect(res.data).toContain('X-Amz-Expires=86400');
  });
});

describe('setObjectVisibility handler', () => {
  it('s3:setObjectVisibility sets the ACL via the account client', async () => {
    const { handlers } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    s3Mock.on(PutObjectAclCommand).resolves({});

    const res = (await handlers.get(CH.setObjectVisibility)!({
      accountId: created.data.id, bucket: 'b', key: 'k', visibility: 'public',
    })) as { ok: boolean; data: string };
    expect(res).toEqual({ ok: true, data: 'public' });
  });
});

describe('retention & legal hold handlers', () => {
  it('s3:getObjectRetention returns none when unset', async () => {
    const { handlers } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    s3Mock.on(GetObjectRetentionCommand).rejects(Object.assign(new Error('none'), { name: 'NoSuchObjectLockConfiguration' }));

    const res = (await handlers.get(CH.getObjectRetention)!({ accountId: created.data.id, bucket: 'b', key: 'k' })) as {
      ok: boolean; data: { mode: string | null; retainUntil: string | null };
    };
    expect(res).toEqual({ ok: true, data: { mode: null, retainUntil: null } });
  });

  it('s3:putObjectLegalHold sets the hold via the account client', async () => {
    const { handlers } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    s3Mock.on(PutObjectLegalHoldCommand).resolves({});

    const res = (await handlers.get(CH.putObjectLegalHold)!({ accountId: created.data.id, bucket: 'b', key: 'k', status: 'ON' })) as {
      ok: boolean; data: boolean;
    };
    expect(res).toEqual({ ok: true, data: true });
  });
});

describe('settings & app info handlers', () => {
  it('settings:get returns the default and settings:set persists a new value', async () => {
    const { handlers } = buildHarness();
    const before = (await handlers.get(CH.getSettings)!()) as { ok: boolean; data: { presignExpirySeconds: number } };
    expect(before).toEqual({ ok: true, data: { presignExpirySeconds: 3600, theme: 'system', language: 'system', autoCheckUpdates: true, lastUpdateCheckAt: null } });

    const saved = (await handlers.get(CH.setSettings)!({ presignExpirySeconds: 86400 })) as { ok: boolean; data: { presignExpirySeconds: number } };
    expect(saved.data.presignExpirySeconds).toBe(86400);

    const after = (await handlers.get(CH.getSettings)!()) as { ok: boolean; data: { presignExpirySeconds: number } };
    expect(after.data.presignExpirySeconds).toBe(86400);
  });

  it('app:getInfo returns version, encryption status, and account count', async () => {
    const { handlers } = buildHarness();
    const res = (await handlers.get(CH.getAppInfo)!()) as {
      ok: boolean; data: { version: string; encryptionAvailable: boolean; accountCount: number };
    };
    expect(res.ok).toBe(true);
    expect(res.data).toEqual({ version: '1.2.3', encryptionAvailable: true, accountCount: 0 });
  });

  it('app:checkForUpdate reports a newer release as available', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      json: async () => ({ tag_name: 'v9.9.9', html_url: 'https://example/release' }),
    });
    const { handlers } = buildHarness({ fetchImpl });
    const res = (await handlers.get(CH.checkForUpdate)!()) as {
      ok: boolean;
      data: { updateAvailable: boolean; latestVersion: string };
    };
    expect(res.ok).toBe(true);
    expect(res.data.updateAvailable).toBe(true);
    expect(res.data.latestVersion).toBe('9.9.9');
  });
});

describe('object ACL handlers', () => {
  it('s3:getObjectAcl returns the mapped ACL via the account client', async () => {
    const { handlers } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    s3Mock.on(GetObjectAclCommand).resolves({
      Owner: { ID: 'o', DisplayName: 'me' },
      Grants: [{ Grantee: { Type: 'CanonicalUser', ID: 'o', DisplayName: 'me' }, Permission: 'FULL_CONTROL' }],
    });

    const res = (await handlers.get(CH.getObjectAcl)!({ accountId: created.data.id, bucket: 'b', key: 'k' })) as {
      ok: boolean; data: { owner: { id: string }; grants: unknown[] };
    };
    expect(res.ok).toBe(true);
    expect(res.data.owner.id).toBe('o');
    expect(res.data.grants).toHaveLength(1);
  });

  it('s3:putObjectAcl writes the ACL via the account client', async () => {
    const { handlers } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    s3Mock.on(PutObjectAclCommand).resolves({});

    const res = (await handlers.get(CH.putObjectAcl)!({
      accountId: created.data.id, bucket: 'b', key: 'k',
      acl: { owner: { id: 'o', displayName: 'me' }, grants: [] },
    })) as { ok: boolean; data: boolean };
    expect(res).toEqual({ ok: true, data: true });
  });
});

describe('metadata edit handlers', () => {
  it('s3:getEditableMetadata returns the mapped fields via the account client', async () => {
    const { handlers } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    s3Mock.on(HeadObjectCommand).resolves({ ContentType: 'text/plain', CacheControl: 'no-cache', ContentDisposition: 'inline', Metadata: { a: '1' } });
    const res = (await handlers.get(CH.getEditableMetadata)!({ accountId: created.data.id, bucket: 'b', key: 'k' })) as {
      ok: boolean; data: { contentType: string | null; cacheControl: string | null; contentDisposition: string | null; metadata: Record<string, string> };
    };
    expect(res.ok).toBe(true);
    expect(res.data.contentType).toBe('text/plain');
    expect(res.data.cacheControl).toBe('no-cache');
    expect(res.data.contentDisposition).toBe('inline');
    expect(res.data.metadata).toEqual({ a: '1' });
  });

  it('s3:updateObjectMetadata applies the metadata changes via the account client', async () => {
    const { handlers } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    s3Mock.on(HeadObjectCommand).resolves({});
    s3Mock.on(CopyObjectCommand).resolves({});
    const res = (await handlers.get(CH.updateObjectMetadata)!({
      accountId: created.data.id, bucket: 'b', key: 'k',
      contentType: 'application/json', cacheControl: null, contentDisposition: null, metadata: {},
    })) as { ok: boolean; data: boolean };
    expect(res).toEqual({ ok: true, data: true });
    const input = s3Mock.commandCalls(CopyObjectCommand)[0].args[0].input;
    expect(input.MetadataDirective).toBe('REPLACE');
    expect(input.Bucket).toBe('b');
    expect(input.Key).toBe('k');
    expect(input.ContentType).toBe('application/json');
  });
});

describe('create bucket handler', () => {
  it('creates a bucket in the account region and returns ok', async () => {
    const { handlers } = buildHarness();
    const created = (await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'eu-central-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    s3Mock.on(CreateBucketCommand).resolves({});

    const res = (await handlers.get(CH.createBucket)!({
      accountId: created.data.id, bucket: 'new-bucket', objectLock: false, versioning: false,
    })) as { ok: boolean; data: boolean };
    expect(res).toEqual({ ok: true, data: true });
    const input = s3Mock.commandCalls(CreateBucketCommand)[0].args[0].input;
    expect(input.Bucket).toBe('new-bucket');
    expect(input.CreateBucketConfiguration).toEqual({ LocationConstraint: 'eu-central-1' });
  });

  it('returns an error result for an unknown account', async () => {
    const { handlers } = buildHarness();
    const res = (await handlers.get(CH.createBucket)!({
      accountId: 'nope', bucket: 'b', objectLock: false, versioning: false,
    })) as { ok: boolean };
    expect(res.ok).toBe(false);
  });
});

describe('custom provider', () => {
  it('accounts:create stores the typed endpoint and path-style toggle', async () => {
    const { handlers, deps } = buildHarness();
    const res = (await handlers.get(CH.accountsCreate)!({
      label: 'MinIO', provider: 'custom', region: 'us-east-1',
      endpoint: 'https://minio.example.com:9000', forcePathStyle: true,
      accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { ok: boolean; data: { endpoint?: string; forcePathStyle: boolean } };
    expect(res.ok).toBe(true);
    expect(res.data.endpoint).toBe('https://minio.example.com:9000');
    expect(res.data.forcePathStyle).toBe(true);
    expect(deps.accounts.list()).toHaveLength(1);
  });

  it('accounts:create honors forcePathStyle=false for a custom host', async () => {
    const { handlers } = buildHarness();
    const res = (await handlers.get(CH.accountsCreate)!({
      label: 'Custom', provider: 'custom', region: 'us-east-1',
      endpoint: 'https://s3.example.com', forcePathStyle: false,
      accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { forcePathStyle: boolean } };
    expect(res.data.forcePathStyle).toBe(false);
  });

  it('accounts:create rejects a custom provider with a missing/invalid endpoint and persists nothing', async () => {
    const { handlers, deps } = buildHarness();
    const res = (await handlers.get(CH.accountsCreate)!({
      label: 'Bad', provider: 'custom', region: 'us-east-1',
      endpoint: 'not-a-url', forcePathStyle: true,
      accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { ok: boolean; error?: { code: string } };
    expect(res.ok).toBe(false);
    expect(res.error?.code).toBe('InvalidEndpoint');
    expect(deps.accounts.list()).toHaveLength(0);
  });

  it('accounts:test succeeds against a custom endpoint', async () => {
    const { handlers } = buildHarness();
    s3Mock.on(ListBucketsCommand).resolves({ Buckets: [{ Name: 'b1' }] });
    const res = (await handlers.get(CH.accountsTest)!({
      label: 'MinIO', provider: 'custom', region: 'us-east-1',
      endpoint: 'https://minio.example.com:9000', forcePathStyle: true,
      accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { ok: boolean };
    expect(res.ok).toBe(true);
  });

  it('accounts:test rejects a custom provider with an invalid endpoint', async () => {
    const { handlers } = buildHarness();
    const res = (await handlers.get(CH.accountsTest)!({
      label: 'Bad', provider: 'custom', region: 'us-east-1',
      endpoint: '', forcePathStyle: true,
      accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { ok: boolean; error?: { code: string } };
    expect(res.ok).toBe(false);
    expect(res.error?.code).toBe('InvalidEndpoint');
  });

  it('accounts:create defaults forcePathStyle to true when omitted for a custom host', async () => {
    const { handlers } = buildHarness();
    const res = (await handlers.get(CH.accountsCreate)!({
      label: 'MinIO', provider: 'custom', region: 'us-east-1',
      endpoint: 'https://minio.example.com:9000',
      accessKeyId: 'AK', secretAccessKey: 'SK',
      // forcePathStyle intentionally omitted
    })) as { data: { forcePathStyle: boolean } };
    expect(res.data.forcePathStyle).toBe(true);
  });

  it('accounts:create rejects a custom endpoint with a non-http(s) protocol', async () => {
    const { handlers, deps } = buildHarness();
    const res = (await handlers.get(CH.accountsCreate)!({
      label: 'FTP', provider: 'custom', region: 'us-east-1',
      endpoint: 'ftp://files.example.com', forcePathStyle: true,
      accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { ok: boolean; error?: { code: string } };
    expect(res.ok).toBe(false);
    expect(res.error?.code).toBe('InvalidEndpoint');
    expect(deps.accounts.list()).toHaveLength(0);
  });
});

describe('bucket versioning channels', () => {
  it('getBucketVersioning delegates to the client', async () => {
    s3Mock.on(GetBucketVersioningCommand).resolves({ Status: 'Enabled' });
    const { handlers, deps } = buildHarness();
    const acc = deps.accounts.create({ label: 'a', provider: 'amazon-s3', endpoint: undefined, region: 'eu-central-1', accessKeyId: 'AK', forcePathStyle: false });
    deps.secrets.set(acc.id, 'sk');
    const res = (await handlers.get(CH.getBucketVersioning)!({ accountId: acc.id, bucket: 'b' })) as { ok: boolean; data: { status: string } };
    expect(res).toEqual({ ok: true, data: { status: 'Enabled' } });
  });

  it('putBucketVersioning sends the chosen status', async () => {
    s3Mock.on(PutBucketVersioningCommand).resolves({});
    const { handlers, deps } = buildHarness();
    const acc = deps.accounts.create({ label: 'a', provider: 'amazon-s3', endpoint: undefined, region: 'eu-central-1', accessKeyId: 'AK', forcePathStyle: false });
    deps.secrets.set(acc.id, 'sk');
    const res = (await handlers.get(CH.putBucketVersioning)!({ accountId: acc.id, bucket: 'b', enabled: false })) as { ok: boolean };
    expect(res).toEqual({ ok: true, data: true });
    expect(s3Mock.commandCalls(PutBucketVersioningCommand)[0].args[0].input.VersioningConfiguration).toEqual({ Status: 'Suspended' });
  });
});

describe('object versions channels', () => {
  function withAccount() {
    const { handlers, deps } = buildHarness();
    const acc = deps.accounts.create({ label: 'a', provider: 'amazon-s3', endpoint: undefined, region: 'eu-central-1', accessKeyId: 'AK', forcePathStyle: false });
    deps.secrets.set(acc.id, 'sk');
    return { handlers, accountId: acc.id };
  }

  it('listObjectVersions returns mapped versions', async () => {
    s3Mock.on(ListObjectVersionsCommand).resolves({ Versions: [{ Key: 'a.txt', VersionId: 'v1', IsLatest: true, LastModified: new Date('2024-01-01T00:00:00Z'), Size: 3, ETag: '"e"' }], IsTruncated: false });
    const { handlers, accountId } = withAccount();
    const res = (await handlers.get(CH.listObjectVersions)!({ accountId, bucket: 'b', key: 'a.txt' })) as { ok: boolean; data: unknown[] };
    expect(res.ok).toBe(true);
    expect(res.data).toHaveLength(1);
  });

  it('deleteObjectVersion sends a versioned delete', async () => {
    s3Mock.on(DeleteObjectCommand).resolves({});
    const { handlers, accountId } = withAccount();
    const res = (await handlers.get(CH.deleteObjectVersion)!({ accountId, bucket: 'b', key: 'a.txt', versionId: 'v1' })) as { ok: boolean };
    expect(res).toEqual({ ok: true, data: true });
    expect(s3Mock.commandCalls(DeleteObjectCommand)[0].args[0].input).toMatchObject({ VersionId: 'v1' });
  });
});

describe('downloadMany handler', () => {
  const mkAccount = async (handlers: Map<string, (...a: unknown[]) => unknown>) =>
    ((await handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } }).data.id;

  it('returns { dir: null, count: 0 } and does nothing when the folder dialog is cancelled', async () => {
    const { handlers, deps } = buildHarness();
    (deps.selectDirectory as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    const id = await mkAccount(handlers);
    const res = await handlers.get(CH.downloadMany)!({ accountId: id, bucket: 'b', basePrefix: '', items: [{ key: 'x.txt', kind: 'object' }], conflict: 'skip', taskId: 'm0' });
    expect(res).toEqual({ ok: true, data: { dir: null, count: 0, skipped: [], failed: [], conflicts: [] } });
    expect(s3Mock.commandCalls(GetObjectCommand)).toHaveLength(0);
    // the task id was never registered: cancel reports nothing to cancel
    expect(await handlers.get(CH.transferCancel)!({ taskId: 'm0' })).toEqual({ ok: true, data: { cancelled: false } });
  });

  it('downloads into the chosen folder and emits progress carrying taskId and file counts', async () => {
    const { handlers, deps, progressEvents } = buildHarness();
    const dir = mkdtempSync(join(tmpdir(), 's3m-many-'));
    (deps.selectDirectory as ReturnType<typeof vi.fn>).mockResolvedValue(dir);
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from([Buffer.from('abc')]) as never, ContentLength: 3 });
    const id = await mkAccount(handlers);
    const res = await handlers.get(CH.downloadMany)!({
      accountId: id, bucket: 'b', basePrefix: 'a/', conflict: 'overwrite',
      items: [{ key: 'a/x.txt', kind: 'object', size: 3 }, { key: '../evil', kind: 'object' }], taskId: 'm1',
    });
    expect(res).toEqual({ ok: true, data: { dir, count: 1, skipped: ['../evil'], failed: [], conflicts: [] } });
    expect(readFileSync(join(dir, 'x.txt'), 'utf8')).toBe('abc');
    expect(progressEvents.every((e) => e.channel === DOWNLOAD_PROGRESS_CHANNEL)).toBe(true);
    expect(progressEvents.at(-1)!.payload).toEqual({ taskId: 'm1', filesDone: 1, filesTotal: 1, loaded: 3, total: 3 });
  });

  it('cancels via transferCancel, rejects a duplicate id, and frees the id afterwards', async () => {
    const { handlers, deps } = buildHarness();
    const dir = mkdtempSync(join(tmpdir(), 's3m-many-'));
    (deps.selectDirectory as ReturnType<typeof vi.fn>).mockResolvedValue(dir);
    const stalled = new Readable({ read() {} });
    stalled.push(Buffer.from('a'));
    s3Mock.on(GetObjectCommand).resolves({ Body: stalled as never, ContentLength: 10 });
    const id = await mkAccount(handlers);
    const args = { accountId: id, bucket: 'b', basePrefix: '', items: [{ key: 'c.txt', kind: 'object' }], conflict: 'skip', taskId: 'm2' };
    const pending = handlers.get(CH.downloadMany)!(args) as Promise<unknown>;
    await new Promise((r) => setTimeout(r, 30));
    expect(await handlers.get(CH.downloadMany)!(args)).toMatchObject({ ok: false, error: { code: 'TransferAlreadyRunning' } });
    expect(await handlers.get(CH.transferCancel)!({ taskId: 'm2' })).toEqual({ ok: true, data: { cancelled: true } });
    expect(await pending).toMatchObject({ ok: false, error: { code: 'Cancelled' } });
    expect(existsSync(join(dir, 'c.txt'))).toBe(false);
    expect(await handlers.get(CH.transferCancel)!({ taskId: 'm2' })).toEqual({ ok: true, data: { cancelled: false } });
  });

  it('applies the conflict policy and reports conflicts', async () => {
    const { handlers, deps } = buildHarness();
    const dir = mkdtempSync(join(tmpdir(), 's3m-many-'));
    writeFileSync(join(dir, 'x.txt'), 'old');
    (deps.selectDirectory as ReturnType<typeof vi.fn>).mockResolvedValue(dir);
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from([Buffer.from('new')]) as never, ContentLength: 3 });
    const id = await mkAccount(handlers);
    const res = await handlers.get(CH.downloadMany)!({
      accountId: id, bucket: 'b', basePrefix: '', items: [{ key: 'x.txt', kind: 'object' }], conflict: 'keepBoth', taskId: 'm3',
    });
    expect(res).toEqual({ ok: true, data: { dir, count: 1, skipped: [], failed: [], conflicts: ['x.txt'] } });
    expect(readFileSync(join(dir, 'x.txt'), 'utf8')).toBe('old');
    expect(readFileSync(join(dir, 'x (1).txt'), 'utf8')).toBe('new');
  });

  it('a retry of a run with failed files reuses its folder without asking again', async () => {
    const { handlers, deps } = buildHarness();
    const dir = mkdtempSync(join(tmpdir(), 's3m-many-'));
    (deps.selectDirectory as ReturnType<typeof vi.fn>).mockResolvedValue(dir);
    let failY = true;
    s3Mock.on(GetObjectCommand).callsFake((input: { Key: string }) => {
      if (input.Key === 'y.txt' && failY) {
        failY = false;
        throw Object.assign(new Error('boom'), { name: 'InternalError' });
      }
      return { Body: Readable.from([Buffer.from(input.Key)]) as never, ContentLength: input.Key.length };
    });
    const id = await mkAccount(handlers);
    const base = { accountId: id, bucket: 'b', basePrefix: '', conflict: 'skip' };
    const first = await handlers.get(CH.downloadMany)!({
      ...base, items: [{ key: 'x.txt', kind: 'object' }, { key: 'y.txt', kind: 'object' }], taskId: 'm5',
    });
    expect(first).toMatchObject({ ok: true, data: { dir, count: 1, failed: ['y.txt'] } });
    const retry = await handlers.get(CH.downloadMany)!({
      ...base, items: [{ key: 'y.txt', kind: 'object' }], taskId: 'm6', retryOf: 'm5',
    });
    expect(retry).toEqual({ ok: true, data: { dir, count: 1, skipped: [], failed: [], conflicts: [] } });
    expect(deps.selectDirectory).toHaveBeenCalledTimes(1);
    expect(readFileSync(join(dir, 'y.txt'), 'utf8')).toBe('y.txt');
  });

  it('asks for a folder when retryOf names no run with failed files', async () => {
    const { handlers, deps } = buildHarness();
    (deps.selectDirectory as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    const id = await mkAccount(handlers);
    await handlers.get(CH.downloadMany)!({
      accountId: id, bucket: 'b', basePrefix: '', items: [{ key: 'x.txt', kind: 'object' }], conflict: 'skip', taskId: 'm7', retryOf: 'nope',
    });
    expect(deps.selectDirectory).toHaveBeenCalledTimes(1);
  });

  it('rejects a missing or unknown conflict policy before asking for a folder', async () => {
    const { handlers, deps } = buildHarness();
    const id = await mkAccount(handlers);
    const res = await handlers.get(CH.downloadMany)!({
      accountId: id, bucket: 'b', basePrefix: '', items: [{ key: 'x.txt', kind: 'object' }], conflict: 'merge', taskId: 'm4',
    });
    expect(res).toMatchObject({ ok: false, error: { code: 'InvalidArgument' } });
    expect(deps.selectDirectory).not.toHaveBeenCalled();
  });
});

describe('sync run ids', () => {
  async function setup() {
    const h = buildHarness();
    const created = (await h.handlers.get(CH.accountsCreate)!({
      label: 'AWS', provider: 'amazon-s3', region: 'us-east-1', accessKeyId: 'AK', secretAccessKey: 'SK',
    })) as { data: { id: string } };
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    s3Mock.on(ListObjectsV2Command).callsFake(async (input: { Bucket: string }) => {
      await gate;
      return input.Bucket === 'src'
        ? { Contents: [{ Key: 'a.txt', Size: 1, ETag: '"e"', LastModified: new Date() }], IsTruncated: false }
        : { Contents: [], IsTruncated: false };
    });
    s3Mock.on(CopyObjectCommand).resolves({});
    const ep = (bucket: string) => ({ accountId: created.data.id, bucket, prefix: '' });
    const run = (runId: string) =>
      h.handlers.get(CH.syncRun)!({ source: ep('src'), dest: ep('dst'), runId }) as Promise<{ ok: boolean; data: { copied: number; canceled: boolean } }>;
    const cancel = (runId: string) => h.handlers.get(CH.syncCancel)!({ runId });
    const tick = () => new Promise((r) => setTimeout(r, 20));
    return { ...h, accountId: created.data.id, release, run, cancel, tick, ep };
  }

  it('cancelling a superseded run id does not cancel the newer run', async () => {
    const { run, cancel, release, tick } = await setup();
    const r1 = run('r1');
    await tick();
    const r2 = run('r2'); // supersedes r1
    await tick();
    expect(await cancel('r1')).toEqual({ ok: true, data: { cancelled: false } });
    release();
    expect((await r1).data.canceled).toBe(true);
    const done2 = await r2;
    expect(done2.data.canceled).toBe(false);
    expect(done2.data.copied).toBe(1);
  });

  it('cancelling the current run id aborts it', async () => {
    const { run, cancel, release, tick } = await setup();
    const r2 = run('r2');
    await tick();
    expect(await cancel('r2')).toEqual({ ok: true, data: { cancelled: true } });
    release();
    expect((await r2).data.canceled).toBe(true);
  });

  it('cancel with an unknown run id reports cancelled: false', async () => {
    const { cancel } = await setup();
    expect(await cancel('nope')).toEqual({ ok: true, data: { cancelled: false } });
  });

  it('forwards progress events stamped with their runId', async () => {
    const { run, release, progressEvents } = await setup();
    release();
    await run('r9');
    const events = progressEvents.filter((e) => e.channel === SYNC_PROGRESS_CHANNEL);
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((e) => (e.payload as { runId: string }).runId === 'r9')).toBe(true);
  });

  it('a local sync supersedes a running bucket sync', async () => {
    const { run, release, tick, accountId, handlers } = await setup();
    const r1 = run('r1');
    await tick();
    const dir = mkdtempSync(join(tmpdir(), 's3m-ls-'));
    const l2 = handlers.get(CH.localSyncRun)!({
      direction: 'upload', localPath: dir, remote: { accountId, bucket: 'dst', prefix: '' }, runId: 'l2',
    }) as Promise<{ ok: boolean; data: { canceled: boolean } }>;
    await tick();
    expect(await handlers.get(CH.syncCancel)!({ runId: 'r1' })).toEqual({ ok: true, data: { cancelled: false } });
    release();
    expect((await r1).data.canceled).toBe(true);
    expect((await l2).data.canceled).toBe(false);
  });
});
