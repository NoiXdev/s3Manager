import { describe, it, expect, vi, beforeEach } from 'vitest';
import { S3Client } from '@aws-sdk/client-s3';

const abort = vi.fn();
const done = vi.fn();
vi.mock('@aws-sdk/lib-storage', () => ({
  Upload: class {
    on() { return this; }
    abort = abort;
    done = done;
  },
}));

import { uploadObject } from './objects';

beforeEach(() => {
  abort.mockReset();
  done.mockReset();
});

const base = { bucket: 'b', key: 'k', filePath: __filename };

describe('uploadObject cancellation', () => {
  it('returns Cancelled and aborts the upload when the signal is already aborted', async () => {
    done.mockResolvedValue({});
    const c = new AbortController();
    c.abort();
    const r = await uploadObject(new S3Client({ region: 'us-east-1' }), { ...base, signal: c.signal });
    expect(r).toMatchObject({ ok: false, error: { code: 'Cancelled' } });
    expect(done).not.toHaveBeenCalled();
  });

  it('calls upload.abort and returns Cancelled when aborted mid-upload', async () => {
    const c = new AbortController();
    done.mockImplementation(() => new Promise(() => {}));
    const p = uploadObject(new S3Client({ region: 'us-east-1' }), { ...base, signal: c.signal });
    await Promise.resolve();
    c.abort();
    const r = await p;
    expect(abort).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ ok: false, error: { code: 'Cancelled' } });
  });

  it('maps an abort-induced rejection to Cancelled, not a generic error', async () => {
    const c = new AbortController();
    done.mockImplementation(
      () => new Promise((_, rej) => c.signal.addEventListener('abort', () => rej(Object.assign(new Error('x'), { name: 'AbortError' })))),
    );
    const p = uploadObject(new S3Client({ region: 'us-east-1' }), { ...base, signal: c.signal });
    await Promise.resolve();
    c.abort();
    expect(await p).toMatchObject({ ok: false, error: { code: 'Cancelled' } });
  });

  it('still reports non-abort failures with their own code', async () => {
    done.mockRejectedValue(Object.assign(new Error('boom'), { name: 'AccessDenied' }));
    const r = await uploadObject(new S3Client({ region: 'us-east-1' }), { ...base, signal: new AbortController().signal });
    expect(r).toMatchObject({ ok: false, error: { code: 'AccessDenied' } });
  });
});
