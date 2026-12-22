import { describe, it, expect, beforeEach } from 'vitest';
import { mockClient } from 'aws-sdk-client-mock';
import { S3Client, GetObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { Readable } from 'node:stream';
import { mkdtempSync, writeFileSync, existsSync, readFileSync, statSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { bulkDownload, safeLocalPath, keepBothName, collisionKey, type BulkProgress } from './bulkDownload';

const s3Mock = mockClient(S3Client);
beforeEach(() => s3Mock.reset());

const tmp = () => mkdtempSync(join(tmpdir(), 's3m-bulk-'));
const body = (s: string) => Readable.from([Buffer.from(s)]) as never;
const bodyFor = (contents: Record<string, string>) => {
  s3Mock.on(GetObjectCommand).callsFake((input: { Key: string }) => ({
    Body: body(contents[input.Key] ?? input.Key),
    ContentLength: Buffer.byteLength(contents[input.Key] ?? input.Key),
  }));
};

describe('safeLocalPath', () => {
  it('maps a key under the base prefix into destDir', () => {
    expect(safeLocalPath('/d', 'a/', 'a/b/c.txt')).toBe('/d/b/c.txt');
  });
  it('keeps unicode, spaces and plus signs unchanged', () => {
    expect(safeLocalPath('/d', 'a/', 'a/über/ä+b.txt')).toBe('/d/über/ä+b.txt');
    expect(safeLocalPath('/d', 'a/', 'a/my file (1).txt')).toBe('/d/my file (1).txt');
  });
  it('rejects traversal and a leading slash', () => {
    expect(safeLocalPath('/d', 'a/', 'a/../../etc/x')).toBeNull();
    expect(safeLocalPath('/d', 'a/', 'a/..')).toBeNull();
    expect(safeLocalPath('/d', '', '/abs')).toBeNull();
    expect(safeLocalPath('/d', 'a/', 'a//abs')).toBeNull();
  });
  it('rejects keys outside the base prefix and empty relative parts', () => {
    expect(safeLocalPath('/d', 'a/', 'b/x.txt')).toBeNull();
    expect(safeLocalPath('/d', 'a/', 'a/')).toBeNull();
  });
  it('treats backslashes as ordinary characters', () => {
    expect(safeLocalPath('/d', '', 'a\\..\\b.txt')).toBe('/d/a\\..\\b.txt');
  });
});

describe('bulkDownload', () => {
  it('skips unsafe keys, never writes outside destDir, and still downloads the safe ones', async () => {
    bodyFor({});
    const root = tmp();
    const dest = join(root, 'dest');
    const r = await bulkDownload(new S3Client({}), {
      bucket: 'b', conflict: 'overwrite', basePrefix: '', destDir: dest,
      items: [
        { key: 'a/../../etc/x', kind: 'object' },
        { key: '/abs', kind: 'object' },
        { key: 'ok.txt', kind: 'object' },
      ],
    });
    expect(r).toEqual({ ok: true, data: { count: 1, skipped: ['a/../../etc/x', '/abs'], failed: [], conflicts: [] } });
    expect(readFileSync(join(dest, 'ok.txt'), 'utf8')).toBe('ok.txt');
    expect(readdirSync(root)).toEqual(['dest']);
    expect(existsSync(join(root, 'etc'))).toBe(false);
    expect(s3Mock.commandCalls(GetObjectCommand)).toHaveLength(1);
  });

  it('round-trips unicode, plus and space keys to local paths', async () => {
    bodyFor({});
    const dest = tmp();
    const r = await bulkDownload(new S3Client({}), {
      bucket: 'b', conflict: 'overwrite', basePrefix: 'a/', destDir: dest,
      items: [
        { key: 'a/über/ä+b.txt', kind: 'object' },
        { key: 'a/my file (1).txt', kind: 'object' },
      ],
    });
    expect(r).toMatchObject({ ok: true, data: { count: 2, skipped: [], failed: [], conflicts: [] } });
    expect(readFileSync(join(dest, 'über', 'ä+b.txt'), 'utf8')).toBe('a/über/ä+b.txt');
    expect(readFileSync(join(dest, 'my file (1).txt'), 'utf8')).toBe('a/my file (1).txt');
    // keys reach S3 unchanged
    expect(s3Mock.commandCalls(GetObjectCommand).map((c) => c.args[0].input.Key)).toEqual(['a/über/ä+b.txt', 'a/my file (1).txt']);
  });

  it('expands a folder over two pages; folder markers create directories', async () => {
    s3Mock.on(ListObjectsV2Command)
      .resolvesOnce({ Contents: [{ Key: 'a/', Size: 0 }, { Key: 'a/one.txt', Size: 3 }], IsTruncated: true, NextContinuationToken: 't2' })
      .resolvesOnce({ Contents: [{ Key: 'a/sub/', Size: 0 }, { Key: 'a/sub/two.txt', Size: 3 }, { Key: 'a/empty/', Size: 0 }], IsTruncated: false });
    bodyFor({ 'a/one.txt': 'one', 'a/sub/two.txt': 'two' });
    const dest = tmp();
    const r = await bulkDownload(new S3Client({}), {
      bucket: 'b', conflict: 'overwrite', basePrefix: 'a/', destDir: dest, items: [{ key: 'a/', kind: 'folder' }],
    });
    expect(r).toEqual({ ok: true, data: { count: 2, skipped: [], failed: [], conflicts: [] } });
    const lists = s3Mock.commandCalls(ListObjectsV2Command);
    expect(lists).toHaveLength(2);
    expect(lists[0].args[0].input).toMatchObject({ Bucket: 'b', Prefix: 'a/' });
    expect(lists[0].args[0].input.Delimiter).toBeUndefined();
    expect(lists[1].args[0].input.ContinuationToken).toBe('t2');
    expect(readFileSync(join(dest, 'one.txt'), 'utf8')).toBe('one');
    expect(readFileSync(join(dest, 'sub', 'two.txt'), 'utf8')).toBe('two');
    expect(statSync(join(dest, 'empty')).isDirectory()).toBe(true);
    expect(s3Mock.commandCalls(GetObjectCommand)).toHaveLength(2);
  });

  it('puts a folder item under the chosen base prefix (parent folder name is kept)', async () => {
    s3Mock.on(ListObjectsV2Command).resolves({ Contents: [{ Key: 'top/docs/x.txt', Size: 1 }] });
    bodyFor({});
    const dest = tmp();
    await bulkDownload(new S3Client({}), {
      bucket: 'b', conflict: 'overwrite', basePrefix: 'top/', destDir: dest, items: [{ key: 'top/docs/', kind: 'folder' }],
    });
    expect(existsSync(join(dest, 'docs', 'x.txt'))).toBe(true);
  });

  it('skips a key equal to basePrefix silently (not counted, not skipped)', async () => {
    s3Mock.on(ListObjectsV2Command).resolves({ Contents: [{ Key: 'a/', Size: 0 }] });
    const dest = tmp();
    const r = await bulkDownload(new S3Client({}), {
      bucket: 'b', conflict: 'overwrite', basePrefix: 'a/', destDir: dest, items: [{ key: 'a/', kind: 'folder' }, { key: 'a/', kind: 'object' }],
    });
    expect(r).toEqual({ ok: true, data: { count: 0, skipped: [], failed: [], conflicts: [] } });
    expect(s3Mock.commandCalls(GetObjectCommand)).toHaveLength(0);
  });

  it('puts a key outside basePrefix into skipped', async () => {
    bodyFor({});
    const dest = tmp();
    const r = await bulkDownload(new S3Client({}), {
      bucket: 'b', conflict: 'overwrite', basePrefix: 'a/', destDir: dest, items: [{ key: 'other/x.txt', kind: 'object' }],
    });
    expect(r).toEqual({ ok: true, data: { count: 0, skipped: ['other/x.txt'], failed: [], conflicts: [] } });
    expect(s3Mock.commandCalls(GetObjectCommand)).toHaveLength(0);
  });

  it('records a failing file in failed and continues with the others', async () => {
    s3Mock.on(GetObjectCommand).callsFake((input: { Key: string }) => {
      if (input.Key === 'a/bad.txt') throw new Error('denied');
      return { Body: body('good'), ContentLength: 4 };
    });
    const dest = tmp();
    const r = await bulkDownload(new S3Client({}), {
      bucket: 'b', conflict: 'overwrite', basePrefix: 'a/', destDir: dest,
      items: [{ key: 'a/1.txt', kind: 'object' }, { key: 'a/bad.txt', kind: 'object' }, { key: 'a/2.txt', kind: 'object' }],
    });
    expect(r).toEqual({ ok: true, data: { count: 2, skipped: [], failed: ['a/bad.txt'], conflicts: [] } });
    expect(existsSync(join(dest, 'bad.txt'))).toBe(false);
    expect(readFileSync(join(dest, '2.txt'), 'utf8')).toBe('good');
  });

  it('returns Cancelled after the first file, keeps it, and removes the partial second file', async () => {
    const c = new AbortController();
    s3Mock.on(GetObjectCommand).callsFake((input: { Key: string }) => {
      if (input.Key === 'a/1.txt') return { Body: body('first'), ContentLength: 5 };
      const b = new Readable({ read() {} });
      b.push(Buffer.from('par'));
      return { Body: b as never, ContentLength: 10 };
    });
    const dest = tmp();
    const r = await bulkDownload(new S3Client({}), {
      bucket: 'b', conflict: 'overwrite', basePrefix: 'a/', destDir: dest, signal: c.signal,
      items: [{ key: 'a/1.txt', kind: 'object', size: 5 }, { key: 'a/2.txt', kind: 'object', size: 10 }],
      onProgress: (p) => {
        if (p.filesDone === 1 && p.loaded > 5) c.abort();
      },
    });
    expect(r).toMatchObject({ ok: false, error: { code: 'Cancelled' } });
    expect(readFileSync(join(dest, '1.txt'), 'utf8')).toBe('first');
    expect(existsSync(join(dest, '2.txt'))).toBe(false);
  });

  it('returns Cancelled without listing when already aborted', async () => {
    const c = new AbortController();
    c.abort();
    const r = await bulkDownload(new S3Client({}), {
      bucket: 'b', conflict: 'overwrite', basePrefix: '', destDir: tmp(), signal: c.signal, items: [{ key: 'x/', kind: 'folder' }],
    });
    expect(r).toMatchObject({ ok: false, error: { code: 'Cancelled' } });
    expect(s3Mock.commandCalls(ListObjectsV2Command)).toHaveLength(0);
  });

  it('reports aggregate progress with known totals', async () => {
    s3Mock.on(ListObjectsV2Command).resolves({
      Contents: [{ Key: 'a/', Size: 0 }, { Key: 'a/1.txt', Size: 3 }, { Key: 'a/2.txt', Size: 4 }],
    });
    bodyFor({ 'a/1.txt': 'abc', 'a/2.txt': 'defg' });
    const events: BulkProgress[] = [];
    await bulkDownload(new S3Client({}), {
      bucket: 'b', conflict: 'overwrite', basePrefix: 'a/', destDir: tmp(), items: [{ key: 'a/', kind: 'folder' }],
      onProgress: (p) => events.push(p),
    });
    expect(events[0]).toEqual({ filesDone: 0, filesTotal: 2, loaded: 0, total: 7 });
    for (let i = 1; i < events.length; i++) expect(events[i].loaded).toBeGreaterThanOrEqual(events[i - 1].loaded);
    expect(events.at(-1)).toEqual({ filesDone: 2, filesTotal: 2, loaded: 7, total: 7 });
  });

  it('survives a throwing onProgress callback', async () => {
    bodyFor({});
    const r = await bulkDownload(new S3Client({}), {
      bucket: 'b', conflict: 'overwrite', basePrefix: '', destDir: tmp(), items: [{ key: 'x.txt', kind: 'object' }],
      onProgress: () => { throw new Error('ui gone'); },
    });
    expect(r).toMatchObject({ ok: true, data: { count: 1 } });
  });

  it('fails with the listing error when expansion fails', async () => {
    s3Mock.on(ListObjectsV2Command).rejects(new Error('nope'));
    const r = await bulkDownload(new S3Client({}), {
      bucket: 'b', conflict: 'overwrite', basePrefix: 'a/', destDir: tmp(), items: [{ key: 'a/', kind: 'folder' }],
    });
    expect(r.ok).toBe(false);
  });

  it('records a folder marker whose mkdir fails in failed and still downloads the rest', async () => {
    s3Mock.on(ListObjectsV2Command).resolves({
      Contents: [{ Key: 'a/blocked/', Size: 0 }, { Key: 'a/ok.txt', Size: 2 }],
    });
    bodyFor({ 'a/ok.txt': 'ok' });
    const dest = tmp();
    writeFileSync(join(dest, 'blocked'), 'i am a file');
    const r = await bulkDownload(new S3Client({}), {
      bucket: 'b', conflict: 'overwrite', basePrefix: 'a/', destDir: dest, items: [{ key: 'a/', kind: 'folder' }],
    });
    expect(r).toEqual({ ok: true, data: { count: 1, skipped: [], failed: ['a/blocked/'], conflicts: [] } });
    expect(readFileSync(join(dest, 'ok.txt'), 'utf8')).toBe('ok');
    expect(readFileSync(join(dest, 'blocked'), 'utf8')).toBe('i am a file');
  });

  it('reports total null when an item size is unknown, numeric when all are known', async () => {
    bodyFor({});
    const unknown: BulkProgress[] = [];
    await bulkDownload(new S3Client({}), {
      bucket: 'b', conflict: 'overwrite', basePrefix: '', destDir: tmp(),
      items: [{ key: 'x.txt', kind: 'object', size: 3 }, { key: 'y.txt', kind: 'object' }],
      onProgress: (p) => unknown.push(p),
    });
    expect(unknown.length).toBeGreaterThan(0);
    expect(unknown.every((p) => p.total === null)).toBe(true);
    const known: BulkProgress[] = [];
    await bulkDownload(new S3Client({}), {
      bucket: 'b', conflict: 'overwrite', basePrefix: '', destDir: tmp(),
      items: [{ key: 'x.txt', kind: 'object', size: 3 }, { key: 'y.txt', kind: 'object', size: 4 }],
      onProgress: (p) => known.push(p),
    });
    expect(known.every((p) => p.total === 7)).toBe(true);
  });

  it('returns Cancelled with no GetObject call when aborted while listing', async () => {
    const c = new AbortController();
    s3Mock.on(ListObjectsV2Command).callsFake(() => {
      c.abort();
      return { Contents: [{ Key: 'a/1.txt', Size: 1 }], IsTruncated: true, NextContinuationToken: 't2' };
    });
    const r = await bulkDownload(new S3Client({}), {
      bucket: 'b', conflict: 'overwrite', basePrefix: 'a/', destDir: tmp(), signal: c.signal, items: [{ key: 'a/', kind: 'folder' }],
    });
    expect(r).toMatchObject({ ok: false, error: { code: 'Cancelled' } });
    expect(s3Mock.commandCalls(GetObjectCommand)).toHaveLength(0);
    expect(s3Mock.commandCalls(ListObjectsV2Command)).toHaveLength(1);
  });
});

describe('keepBothName', () => {
  it('inserts the counter before the extension', () => {
    expect(keepBothName('/d/report.pdf', 1)).toBe('/d/report (1).pdf');
    expect(keepBothName('/d/report.pdf', 2)).toBe('/d/report (2).pdf');
  });
  it('appends the counter to dotfiles and names without an extension', () => {
    expect(keepBothName('/d/.env', 1)).toBe('/d/.env (1)');
    expect(keepBothName('/d/README', 3)).toBe('/d/README (3)');
  });
});

describe('collisionKey', () => {
  it('normalises to NFC and lower-cases on darwin and win32 only', () => {
    const nfd = 'a\u0308.txt'; // "ä" decomposed
    expect(collisionKey('/d/' + nfd.toUpperCase(), 'darwin')).toBe('/d/ä.txt'.normalize('NFC'));
    expect(collisionKey('/d/A.TXT', 'win32')).toBe('/d/a.txt');
    expect(collisionKey('/d/A.TXT', 'linux')).toBe('/d/A.TXT');
    expect(collisionKey('/d/' + nfd, 'linux')).toBe('/d/ä.txt'.normalize('NFC'));
  });
});

describe('bulkDownload conflict policy', () => {
  const run = (dest: string, conflict: 'skip' | 'overwrite' | 'keepBoth', keys: string[]) =>
    bulkDownload(new S3Client({}), {
      bucket: 'b', conflict, basePrefix: '', destDir: dest, items: keys.map((key) => ({ key, kind: 'object' as const })),
    });

  it('skip leaves an existing file untouched and lists it in conflicts', async () => {
    bodyFor({ 'x.txt': 'new', 'y.txt': 'why' });
    const dest = tmp();
    writeFileSync(join(dest, 'x.txt'), 'old');
    const r = await run(dest, 'skip', ['x.txt', 'y.txt']);
    expect(r).toEqual({ ok: true, data: { count: 1, skipped: [], failed: [], conflicts: ['x.txt'] } });
    expect(readFileSync(join(dest, 'x.txt'), 'utf8')).toBe('old');
    expect(readFileSync(join(dest, 'y.txt'), 'utf8')).toBe('why');
    expect(s3Mock.commandCalls(GetObjectCommand).map((c) => c.args[0].input.Key)).toEqual(['y.txt']);
  });

  it('overwrite replaces an existing file and lists it in conflicts', async () => {
    bodyFor({ 'x.txt': 'new' });
    const dest = tmp();
    writeFileSync(join(dest, 'x.txt'), 'old');
    const r = await run(dest, 'overwrite', ['x.txt']);
    expect(r).toEqual({ ok: true, data: { count: 1, skipped: [], failed: [], conflicts: ['x.txt'] } });
    expect(readFileSync(join(dest, 'x.txt'), 'utf8')).toBe('new');
  });

  it('keepBoth writes to the first free numbered name', async () => {
    bodyFor({ 'x.txt': 'new', '.env': 'dot' });
    const dest = tmp();
    writeFileSync(join(dest, 'x.txt'), 'old');
    writeFileSync(join(dest, 'x (1).txt'), 'old1');
    writeFileSync(join(dest, '.env'), 'olddot');
    const r = await run(dest, 'keepBoth', ['x.txt', '.env']);
    expect(r).toEqual({ ok: true, data: { count: 2, skipped: [], failed: [], conflicts: ['x.txt', '.env'] } });
    expect(readFileSync(join(dest, 'x.txt'), 'utf8')).toBe('old');
    expect(readFileSync(join(dest, 'x (1).txt'), 'utf8')).toBe('old1');
    expect(readFileSync(join(dest, 'x (2).txt'), 'utf8')).toBe('new');
    expect(readFileSync(join(dest, '.env'), 'utf8')).toBe('olddot');
    expect(readFileSync(join(dest, '.env (1)'), 'utf8')).toBe('dot');
  });

  it('does not count a repeated key or distinct target paths as conflicts', async () => {
    bodyFor({ 'a/x.txt': 'first', 'b/x.txt': 'second' });
    const dest = tmp();
    const r = await bulkDownload(new S3Client({}), {
      bucket: 'b', conflict: 'keepBoth', basePrefix: '', destDir: dest,
      items: [{ key: 'a/x.txt', kind: 'object' }, { key: 'a/x.txt', kind: 'object' }, { key: 'b/x.txt', kind: 'object' }],
    });
    expect(r).toEqual({ ok: true, data: { count: 2, skipped: [], failed: [], conflicts: [] } });
  });

  it('detects within-run collisions of differently normalised names (NFC vs NFD)', async () => {
    const nfc = 'ä.txt'.normalize('NFC');
    const nfd = 'ä.txt'.normalize('NFD');
    bodyFor({ [nfc]: 'composed', [nfd]: 'decomposed' });
    const dest = tmp();
    const r = await run(dest, 'skip', [nfc, nfd]);
    expect(r).toEqual({ ok: true, data: { count: 1, skipped: [], failed: [], conflicts: [nfd] } });
    expect(s3Mock.commandCalls(GetObjectCommand)).toHaveLength(1);
  });

  it.runIf(process.platform === 'darwin' || process.platform === 'win32')(
    'detects within-run collisions that differ only in case on case-insensitive platforms (keepBoth)',
    async () => {
      bodyFor({ 'Readme.md': 'upper', 'readme.md': 'lower' });
      const dest = tmp();
      const r = await run(dest, 'keepBoth', ['Readme.md', 'readme.md']);
      expect(r).toEqual({ ok: true, data: { count: 2, skipped: [], failed: [], conflicts: ['readme.md'] } });
      expect(readFileSync(join(dest, 'Readme.md'), 'utf8')).toBe('upper');
      expect(readFileSync(join(dest, 'readme (1).md'), 'utf8')).toBe('lower');
    },
  );

  it('counts only files that will be written in filesTotal when skipping', async () => {
    bodyFor({});
    const dest = tmp();
    writeFileSync(join(dest, 'x.txt'), 'old');
    const events: BulkProgress[] = [];
    await bulkDownload(new S3Client({}), {
      bucket: 'b', conflict: 'skip', basePrefix: '', destDir: dest,
      items: [{ key: 'x.txt', kind: 'object' }, { key: 'y.txt', kind: 'object' }],
      onProgress: (p) => events.push(p),
    });
    expect(events.at(-1)).toMatchObject({ filesDone: 1, filesTotal: 1 });
  });
});
