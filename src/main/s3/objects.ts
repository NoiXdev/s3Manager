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
import { createReadStream, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import type { Readable } from 'node:stream';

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

export async function downloadObject(
  client: S3Client,
  args: { bucket: string; key: string; destPath: string; versionId?: string },
): Promise<Result<{ path: string }>> {
  try {
    const out = await client.send(
      new GetObjectCommand({ Bucket: args.bucket, Key: args.key, VersionId: args.versionId }),
    );
    if (!out.Body) return err('EmptyBody', 'Object has no body');
    await pipeline(out.Body as Readable, createWriteStream(args.destPath));
    return ok({ path: args.destPath });
  } catch (e) {
    return toErr(e);
  }
}
