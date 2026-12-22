import {
  S3Client,
  ListBucketsCommand,
  ListObjectsV2Command,
  HeadObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Upload } from '@aws-sdk/lib-storage';
import { ok, err, type Result } from '../shared/result';
import { transformListing, type Listing } from './listTransform';
import { createReadStream, createWriteStream, constants as fsConstants } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { once } from 'node:events';
import { rm, rename, access } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { basename, dirname, join } from 'node:path';
import { Transform, type Readable } from 'node:stream';

export function toErr(e: unknown): Result<never> {
  const code = (e as { name?: string })?.name ?? 'UnknownError';
  const message = (e as { message?: string })?.message ?? 'Unexpected error';
  return err(code, message);
}

export async function listBuckets(client: S3Client): Promise<Result<string[]>> {
  try {
    const out = await client.send(new ListBucketsCommand({}));
    return ok((out.Buckets ?? []).map((b) => b.Name!).filter(Boolean));
  } catch (e) {
    return toErr(e);
  }
}

export interface ListObjectsArgs {
  bucket: string;
  prefix: string;
  continuationToken?: string;
}

export interface ListObjectsResult extends Listing {
  nextToken: string | null;
}

export async function listObjects(
  client: S3Client,
  args: ListObjectsArgs,
): Promise<Result<ListObjectsResult>> {
  try {
    const out = await client.send(
      new ListObjectsV2Command({
        Bucket: args.bucket,
        Prefix: args.prefix || undefined,
        Delimiter: '/',
        ContinuationToken: args.continuationToken,
      }),
    );
    const listing = transformListing(out, args.prefix);
    return ok({ ...listing, nextToken: out.NextContinuationToken ?? null });
  } catch (e) {
    return toErr(e);
  }
}

export interface ObjectMetadata {
  size: number;
  contentType: string | null;
  lastModified: string | null;
  storageClass: string | null;
  etag: string | null;
  metadata: Record<string, string>;
}

export async function headObject(
  client: S3Client,
  args: { bucket: string; key: string },
): Promise<Result<ObjectMetadata>> {
  try {
    const out = await client.send(
      new HeadObjectCommand({ Bucket: args.bucket, Key: args.key }),
    );
    return ok({
      size: out.ContentLength ?? 0,
      contentType: out.ContentType ?? null,
      lastModified: out.LastModified ? out.LastModified.toISOString() : null,
      storageClass: out.StorageClass ?? null,
      etag: out.ETag ?? null,
      metadata: out.Metadata ?? {},
    });
  } catch (e) {
    return toErr(e);
  }
}

export async function presignGetUrl(
  client: S3Client,
  args: { bucket: string; key: string; expiresIn: number; versionId?: string },
): Promise<Result<string>> {
  try {
    const url = await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: args.bucket, Key: args.key, VersionId: args.versionId }),
      { expiresIn: args.expiresIn },
    );
    return ok(url);
  } catch (e) {
    return toErr(e);
  }
}

export async function presignPutUrl(
  client: S3Client,
  args: { bucket: string; key: string; expiresIn: number },
): Promise<Result<string>> {
  try {
    const url = await getSignedUrl(
      client,
      new PutObjectCommand({ Bucket: args.bucket, Key: args.key }),
      { expiresIn: args.expiresIn },
    );
    return ok(url);
  } catch (e) {
    return toErr(e);
  }
}

export async function deleteObject(
  client: S3Client,
  args: { bucket: string; key: string },
): Promise<Result<number>> {
  try {
    await client.send(new DeleteObjectCommand({ Bucket: args.bucket, Key: args.key }));
    return ok(1);
  } catch (e) {
    return toErr(e);
  }
}

export async function deleteFolder(
  client: S3Client,
  args: { bucket: string; prefix: string },
): Promise<Result<number>> {
  try {
    if (!args.prefix || !args.prefix.trim() || args.prefix === '/') {
      return err('InvalidPrefix', 'Refusing to delete with an empty or root prefix');
    }
    let token: string | undefined;
    let deleted = 0;
    do {
      const listed = await client.send(
        new ListObjectsV2Command({
          Bucket: args.bucket,
          Prefix: args.prefix,
          ContinuationToken: token,
        }),
      );
      const keys = (listed.Contents ?? []).map((c) => c.Key!).filter(Boolean);
      for (let i = 0; i < keys.length; i += 1000) {
        const batch = keys.slice(i, i + 1000);
        await client.send(
          new DeleteObjectsCommand({
            Bucket: args.bucket,
            Delete: { Objects: batch.map((Key) => ({ Key })) },
          }),
        );
        deleted += batch.length;
      }
      token = listed.NextContinuationToken;
    } while (token);
    return ok(deleted);
  } catch (e) {
    return toErr(e);
  }
}

export interface UploadArgs {
  bucket: string;
  key: string;
  filePath: string;
  contentType?: string;
  onProgress?: (loaded: number, total: number | undefined) => void;
  /** Aborts the upload (and its multipart upload) when triggered; the result is code 'Cancelled'. */
  signal?: AbortSignal;
}

class CancelledError extends Error {}

export async function uploadObject(
  client: S3Client,
  args: UploadArgs,
): Promise<Result<{ key: string }>> {
  const { signal } = args;
  if (signal?.aborted) return err('Cancelled', 'Upload cancelled');
  let onAbort: (() => void) | undefined;
  try {
    const upload = new Upload({
      client,
      params: {
        Bucket: args.bucket,
        Key: args.key,
        Body: createReadStream(args.filePath),
        ContentType: args.contentType,
      },
    });
    if (args.onProgress) {
      upload.on('httpUploadProgress', (p) => args.onProgress!(p.loaded ?? 0, p.total));
    }
    const done = upload.done();
    if (!signal) {
      await done;
    } else {
      const aborted = new Promise<never>((_, reject) => {
        onAbort = () => {
          void Promise.resolve(upload.abort()).catch(() => undefined);
          reject(new CancelledError());
        };
        signal.addEventListener('abort', onAbort, { once: true });
      });
      done.catch(() => undefined); // the raced-away rejection must not go unhandled
      await Promise.race([done, aborted]);
    }
    return ok({ key: args.key });
  } catch (e) {
    if (signal?.aborted || e instanceof CancelledError) return err('Cancelled', 'Upload cancelled');
    return toErr(e);
  } finally {
    if (onAbort) signal?.removeEventListener('abort', onAbort);
  }
}

export interface DownloadArgs {
  bucket: string;
  key: string;
  destPath: string;
  versionId?: string;
  /**
   * Aborts the download; the result is code 'Cancelled'. Only the temp `.part` file is removed —
   * an existing file at `destPath` is left untouched.
   */
  signal?: AbortSignal;
  /**
   * Monotonic byte counts, at most one call per 100 ms plus the final count on success;
   * `total` is null when the response has no ContentLength.
   */
  onProgress?: (loaded: number, total: number | null) => void;
}

const PROGRESS_INTERVAL_MS = 100;

/** Hidden temp sibling of `destPath` that a download streams into before it is renamed into place. */
export function partPathFor(destPath: string): string {
  return join(dirname(destPath), `.${basename(destPath)}.${randomBytes(4).toString('hex')}.part`);
}

/** A rename would silently replace a read-only file; refuse like an in-place write would. */
async function assertReplaceable(destPath: string): Promise<void> {
  try {
    await access(destPath, fsConstants.W_OK);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
}

/**
 * Streams an object to `destPath` via a temp `.part` sibling that is renamed onto `destPath` only once
 * the whole body is written. A failure or cancel removes only the `.part`, so an existing file at
 * `destPath` is never truncated or removed.
 */
export async function downloadObject(
  client: S3Client,
  args: DownloadArgs,
): Promise<Result<{ path: string }>> {
  const { signal } = args;
  if (signal?.aborted) return err('Cancelled', 'Download cancelled');
  let partPath: string | null = null;
  /** The response body until `pipeline` owns it; destroyed on any failure before that, so the socket is freed. */
  let unpiped: Readable | null = null;
  let sink: ReturnType<typeof createWriteStream> | null = null;
  try {
    const out = await client.send(
      new GetObjectCommand({ Bucket: args.bucket, Key: args.key, VersionId: args.versionId }),
      { abortSignal: signal },
    );
    if (!out.Body) return err('EmptyBody', 'Object has no body');
    unpiped = out.Body as Readable;
    const total = out.ContentLength ?? null;
    let loaded = 0;
    let reported = -1;
    let reportedAt: number | null = null;
    /** At most one callback per PROGRESS_INTERVAL_MS; `final` always goes out. */
    const report = (final = false) => {
      if (reported === loaded) return;
      const at = Date.now();
      if (!final && reportedAt !== null && at - reportedAt < PROGRESS_INTERVAL_MS) return;
      reported = loaded;
      reportedAt = at;
      try {
        args.onProgress?.(loaded, total);
      } catch {
        // progress is best-effort; a throwing callback must not break the stream
      }
    };
    const counter = new Transform({
      transform(chunk: Buffer, _enc, cb) {
        loaded += chunk.length;
        report();
        cb(null, chunk);
      },
    });
    await assertReplaceable(args.destPath);
    const candidate = partPathFor(args.destPath);
    sink = createWriteStream(candidate, { flags: 'wx' });
    // Only a file this run created may be cleaned up: a failed exclusive open (EEXIST) rejects here
    // and leaves `partPath` null, so the catch below never removes someone else's file.
    await once(sink, 'open');
    partPath = candidate;
    unpiped = null;
    await pipeline(out.Body as Readable, counter, sink, signal ? { signal } : {});
    if (signal?.aborted) throw Object.assign(new Error('Download cancelled'), { name: 'AbortError' });
    await rename(partPath, args.destPath);
    partPath = null;
    report(true);
    return ok({ path: args.destPath });
  } catch (e) {
    unpiped?.destroy();
    if (sink && !sink.destroyed) sink.destroy();
    if (partPath) await rm(partPath, { force: true }).catch(() => undefined);
    if (signal?.aborted || (e as { name?: string })?.name === 'AbortError') {
      return err('Cancelled', 'Download cancelled');
    }
    return toErr(e);
  }
}
