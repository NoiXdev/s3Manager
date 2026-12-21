import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mockClient } from 'aws-sdk-client-mock';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { Readable } from 'node:stream';
import { readFileSync, mkdtempSync, existsSync, writeFileSync, chmodSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { downloadObject } from './objects';

vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:crypto')>();
  return { ...actual, randomBytes: vi.fn(actual.randomBytes) };
});
import { randomBytes } from 'node:crypto';

const s3Mock = mockClient(S3Client);
beforeEach(() => s3Mock.reset());

describe('downloadObject', () => {
  it('streams the object body to a local file', async () => {
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from([Buffer.from('file bytes')]) as never });
    const dir = mkdtempSync(join(tmpdir(), 's3m-'));
    const dest = join(dir, 'out.bin');

    const r = await downloadObject(new S3Client({}), { bucket: 'b', key: 'k', destPath: dest });
    expect(r).toEqual({ ok: true, data: { path: dest } });
    expect(readFileSync(dest, 'utf8')).toBe('file bytes');
  });

  it('includes VersionId in the GetObject request when provided', async () => {
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from([Buffer.from('hi')]) as never });
    const dir = mkdtempSync(join(tmpdir(), 's3m-'));
    const dest = join(dir, 'out.bin');

    const r = await downloadObject(new S3Client({}), { bucket: 'b', key: 'a.txt', destPath: dest, versionId: 'v1' });
    expect(r).toEqual({ ok: true, data: { path: dest } });
    expect(s3Mock.commandCalls(GetObjectCommand)[0].args[0].input).toMatchObject({
      Bucket: 'b',
      Key: 'a.txt',
      VersionId: 'v1',
    });
  });

  it('omits VersionId from the GetObject request when not provided', async () => {
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from([Buffer.from('hi')]) as never });
    const dir = mkdtempSync(join(tmpdir(), 's3m-'));
    const dest = join(dir, 'out2.bin');

    await downloadObject(new S3Client({}), { bucket: 'b', key: 'a.txt', destPath: dest });
    expect(s3Mock.commandCalls(GetObjectCommand)[0].args[0].input.VersionId).toBeUndefined();
  });
});

const CHUNK = 64 * 1024;
const chunks = () => [0, 1, 2].map((i) => Buffer.alloc(CHUNK, i));
const tmpDest = () => join(mkdtempSync(join(tmpdir(), 's3m-')), 'out.bin');

describe('downloadObject progress and cancel', () => {
  it('reports monotonic progress ending at the total', async () => {
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from(chunks()) as never, ContentLength: 3 * CHUNK });
    const calls: Array<[number, number | null]> = [];
    const dest = tmpDest();
    const r = await downloadObject(new S3Client({}), {
      bucket: 'b', key: 'k', destPath: dest, onProgress: (l, t) => calls.push([l, t]),
    });
    expect(r.ok).toBe(true);
    expect(calls.length).toBeGreaterThan(0);
    for (let i = 1; i < calls.length; i++) expect(calls[i][0]).toBeGreaterThanOrEqual(calls[i - 1][0]);
    expect(calls.at(-1)).toEqual([3 * CHUNK, 3 * CHUNK]);
  });

  it('reports a null total when ContentLength is unknown', async () => {
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from(chunks()) as never });
    const calls: Array<[number, number | null]> = [];
    await downloadObject(new S3Client({}), {
      bucket: 'b', key: 'k', destPath: tmpDest(), onProgress: (l, t) => calls.push([l, t]),
    });
    expect(calls.every(([, t]) => t === null)).toBe(true);
    expect(calls.at(-1)![0]).toBe(3 * CHUNK);
  });

  it('returns Cancelled and removes the partial file when aborted mid-stream', async () => {
    const c = new AbortController();
    async function* body() {
      yield chunks()[0];
      await new Promise((res) => setTimeout(res, 20));
      yield chunks()[1];
      await new Promise(() => {});
    }
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from(body()) as never, ContentLength: 3 * CHUNK });
    const dest = tmpDest();
    const r = await downloadObject(new S3Client({}), {
      bucket: 'b', key: 'k', destPath: dest, signal: c.signal, onProgress: () => c.abort(),
    });
    expect(r).toMatchObject({ ok: false, error: { code: 'Cancelled' } });
    expect(existsSync(dest)).toBe(false);
  });

  it('removes the partial file and fails on a stream error', async () => {
    async function* body() {
      yield chunks()[0];
      throw new Error('boom');
    }
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from(body()) as never });
    const dest = tmpDest();
    const r = await downloadObject(new S3Client({}), { bucket: 'b', key: 'k', destPath: dest });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).not.toBe('Cancelled');
    expect(existsSync(dest)).toBe(false);
  });

  it('sends nothing and writes nothing when already aborted', async () => {
    const c = new AbortController();
    c.abort();
    const dest = tmpDest();
    const r = await downloadObject(new S3Client({}), { bucket: 'b', key: 'k', destPath: dest, signal: c.signal });
    expect(r).toMatchObject({ ok: false, error: { code: 'Cancelled' } });
    expect(s3Mock.commandCalls(GetObjectCommand).length).toBe(0);
    expect(existsSync(dest)).toBe(false);
  });

  it('keeps a pre-existing file when the send itself fails', async () => {
    s3Mock.on(GetObjectCommand).rejects(new Error('denied'));
    const dest = tmpDest();
    writeFileSync(dest, 'old');
    const r = await downloadObject(new S3Client({}), { bucket: 'b', key: 'k', destPath: dest });
    expect(r.ok).toBe(false);
    expect(readFileSync(dest, 'utf8')).toBe('old');
  });

  it('keeps a pre-existing file when the object has no body', async () => {
    s3Mock.on(GetObjectCommand).resolves({});
    const dest = tmpDest();
    writeFileSync(dest, 'old');
    const r = await downloadObject(new S3Client({}), { bucket: 'b', key: 'k', destPath: dest });
    expect(r.ok).toBe(false);
    expect(readFileSync(dest, 'utf8')).toBe('old');
  });

  it('passes the abort signal to the request', async () => {
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from([Buffer.from('x')]) as never });
    const c = new AbortController();
    const send = vi.spyOn(S3Client.prototype, 'send');
    await downloadObject(new S3Client({}), { bucket: 'b', key: 'k', destPath: tmpDest(), signal: c.signal });
    expect(send.mock.calls[0][1]).toMatchObject({ abortSignal: c.signal });
    send.mockRestore();
  });

  it('completes when onProgress throws', async () => {
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from(chunks()) as never, ContentLength: 3 * CHUNK });
    const dest = tmpDest();
    const r = await downloadObject(new S3Client({}), {
      bucket: 'b', key: 'k', destPath: dest, onProgress: () => { throw new Error('gone'); },
    });
    expect(r.ok).toBe(true);
    expect(readFileSync(dest).length).toBe(3 * CHUNK);
  });

  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
    'keeps a pre-existing read-only file when opening it for write fails',
    async () => {
      s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from(chunks()) as never });
      const dest = tmpDest();
      writeFileSync(dest, 'old');
      chmodSync(dest, 0o444);
      const r = await downloadObject(new S3Client({}), { bucket: 'b', key: 'k', destPath: dest });
      expect(r.ok).toBe(false);
      expect(readFileSync(dest, 'utf8')).toBe('old');
    },
  );
});

describe('downloadObject never destroys an existing file', () => {
  const partFiles = (dir: string) => readdirSync(dir).filter((n) => n.endsWith('.part'));

  it('keeps the original content and leaves no .part when cancelled mid-stream', async () => {
    const c = new AbortController();
    async function* body() {
      yield chunks()[0];
      await new Promise((res) => setTimeout(res, 20));
      yield chunks()[1];
      await new Promise(() => {});
    }
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from(body()) as never, ContentLength: 3 * CHUNK });
    const dest = tmpDest();
    writeFileSync(dest, 'original');
    const r = await downloadObject(new S3Client({}), {
      bucket: 'b', key: 'k', destPath: dest, signal: c.signal, onProgress: () => c.abort(),
    });
    expect(r).toMatchObject({ ok: false, error: { code: 'Cancelled' } });
    expect(readFileSync(dest, 'utf8')).toBe('original');
    expect(partFiles(dirname(dest))).toEqual([]);
  });

  it('keeps the original content and leaves no .part on a stream error', async () => {
    async function* body() {
      yield chunks()[0];
      throw new Error('boom');
    }
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from(body()) as never });
    const dest = tmpDest();
    writeFileSync(dest, 'original');
    const r = await downloadObject(new S3Client({}), { bucket: 'b', key: 'k', destPath: dest });
    expect(r.ok).toBe(false);
    expect(readFileSync(dest, 'utf8')).toBe('original');
    expect(partFiles(dirname(dest))).toEqual([]);
  });

  it('replaces the existing file on success and leaves no .part', async () => {
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from([Buffer.from('new bytes')]) as never });
    const dest = tmpDest();
    writeFileSync(dest, 'original');
    const r = await downloadObject(new S3Client({}), { bucket: 'b', key: 'k', destPath: dest });
    expect(r).toEqual({ ok: true, data: { path: dest } });
    expect(readFileSync(dest, 'utf8')).toBe('new bytes');
    expect(partFiles(dirname(dest))).toEqual([]);
  });

  it('writes to a hidden .part sibling while streaming', async () => {
    const seen: string[] = [];
    const dest = tmpDest();
    async function* body() {
      yield Buffer.from('a');
      await new Promise((res) => setTimeout(res, 10));
      seen.push(...readdirSync(dirname(dest)));
      yield Buffer.from('b');
    }
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from(body()) as never });
    const r = await downloadObject(new S3Client({}), { bucket: 'b', key: 'k', destPath: dest });
    expect(r.ok).toBe(true);
    expect(seen.some((n) => /^\.out\.bin\.[a-z0-9]+\.part$/.test(n))).toBe(true);
    expect(seen).not.toContain('out.bin');
    expect(readFileSync(dest, 'utf8')).toBe('ab');
  });
});

describe('downloadObject progress throttling', () => {
  const tenChunks = () => Array.from({ length: 10 }, (_, i) => Buffer.alloc(1024, i));

  it('reports at most once per 100 ms and always delivers the final count', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from(tenChunks()) as never, ContentLength: 10 * 1024 });
    const calls: number[] = [];
    const r = await downloadObject(new S3Client({}), {
      bucket: 'b', key: 'k', destPath: tmpDest(), onProgress: (l) => calls.push(l),
    });
    now.mockRestore();
    expect(r.ok).toBe(true);
    expect(calls).toEqual([1024, 10 * 1024]);
  });

  it('reports every chunk when they arrive more than 100 ms apart', async () => {
    let clock = 1_000_000;
    const now = vi.spyOn(Date, 'now').mockImplementation(() => (clock += 150));
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from(tenChunks()) as never, ContentLength: 10 * 1024 });
    const calls: number[] = [];
    await downloadObject(new S3Client({}), {
      bucket: 'b', key: 'k', destPath: tmpDest(), onProgress: (l) => calls.push(l),
    });
    now.mockRestore();
    expect(calls).toEqual(Array.from({ length: 10 }, (_, i) => (i + 1) * 1024));
  });
});

describe('downloadObject .part collision', () => {
  it('does not remove a .part file it did not create when the exclusive open fails with EEXIST', async () => {
    s3Mock.on(GetObjectCommand).resolves({ Body: Readable.from(chunks()) as never });
    const dest = tmpDest();
    const colliding = join(dirname(dest), '.out.bin.deadbeef.part');
    writeFileSync(colliding, 'foreign');
    vi.mocked(randomBytes).mockImplementationOnce((() => Buffer.from([0xde, 0xad, 0xbe, 0xef])) as never);

    const r = await downloadObject(new S3Client({}), { bucket: 'b', key: 'k', destPath: dest });

    expect(r.ok).toBe(false);
    expect(existsSync(colliding)).toBe(true);
    expect(readFileSync(colliding, 'utf8')).toBe('foreign');
    expect(existsSync(dest)).toBe(false);
  });

  it('destroys the response body when the exclusive open fails', async () => {
    const body = Readable.from(chunks());
    s3Mock.on(GetObjectCommand).resolves({ Body: body as never });
    const dest = tmpDest();
    writeFileSync(join(dirname(dest), '.out.bin.deadbeef.part'), 'foreign');
    vi.mocked(randomBytes).mockImplementationOnce((() => Buffer.from([0xde, 0xad, 0xbe, 0xef])) as never);

    const r = await downloadObject(new S3Client({}), { bucket: 'b', key: 'k', destPath: dest });

    expect(r.ok).toBe(false);
    expect(body.destroyed).toBe(true);
  });
});
