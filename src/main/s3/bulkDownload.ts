import { mkdir } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { ListObjectsV2Command, type S3Client } from '@aws-sdk/client-s3';
import { ok, err, type Result } from '../shared/result';
import { downloadObject, toErr } from './objects';

export interface BulkItem {
  key: string;
  kind: 'folder' | 'object';
  /** Size in bytes when the caller knows it; only used for aggregate progress. */
  size?: number;
}

export interface BulkProgress {
  filesDone: number;
  filesTotal: number;
  loaded: number;
  /** Sum of all file sizes, or null when any size is unknown. */
  total: number | null;
}

export interface BulkDownloadArgs {
  bucket: string;
  basePrefix: string;
  items: BulkItem[];
  destDir: string;
  signal?: AbortSignal;
  onProgress?: (p: BulkProgress) => void;
}

export interface BulkDownloadResult {
  /** Files written (folder markers are not counted). */
  count: number;
  /** Keys refused because they would map outside destDir (or outside basePrefix). */
  skipped: string[];
  /** Keys whose download failed; the run continued past them. */
  failed: string[];
}

/**
 * Maps an object key to a local path under `destDir`, or null when it is unsafe:
 * the key is outside `basePrefix`, the relative part is empty or starts with `/`,
 * or the resolved path is not strictly inside `destDir` (e.g. `../` traversal).
 * Backslashes are ordinary characters (not separators) on POSIX.
 */
export function safeLocalPath(destDir: string, basePrefix: string, key: string): string | null {
  if (!key.startsWith(basePrefix)) return null;
  const rel = key.slice(basePrefix.length);
  if (rel === '' || rel.startsWith('/') || rel.includes('\0')) return null;
  const root = resolve(destDir);
  const full = resolve(root, rel);
  const back = relative(root, full);
  if (back === '' || back === '..' || back.startsWith('..' + sep) || isAbsolute(back)) return null;
  return full;
}

interface Entry {
  key: string;
  size?: number;
}

async function expandFolder(
  client: S3Client,
  bucket: string,
  prefix: string,
  signal?: AbortSignal,
): Promise<Entry[]> {
  const out: Entry[] = [];
  let token: string | undefined;
  do {
    if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    const page = await client.send(
      new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }),
      { abortSignal: signal },
    );
    for (const o of page.Contents ?? []) {
      if (o.Key) out.push({ key: o.Key, size: o.Size });
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return out;
}

export async function bulkDownload(
  client: S3Client,
  args: BulkDownloadArgs,
): Promise<Result<BulkDownloadResult>> {
  const { bucket, basePrefix, destDir, signal } = args;
  if (signal?.aborted) return err('Cancelled', 'Download cancelled');
  try {
    // Expand everything first so totals are known before any byte is written.
    const entries: Entry[] = [];
    for (const item of args.items) {
      if (item.kind === 'folder') {
        const prefix = item.key.endsWith('/') ? item.key : item.key + '/';
        entries.push(...(await expandFolder(client, bucket, prefix, signal)));
      } else {
        entries.push({ key: item.key, size: item.size });
      }
    }

    const skipped: string[] = [];
    const failed: string[] = [];
    const dirs: { key: string; path: string }[] = [];
    const files: { key: string; path: string; size?: number }[] = [];
    const seen = new Set<string>();
    for (const e of entries) {
      if (seen.has(e.key)) continue;
      seen.add(e.key);
      if (e.key === basePrefix) continue; // the base folder marker maps to destDir itself
      const path = safeLocalPath(destDir, basePrefix, e.key);
      if (path === null) {
        skipped.push(e.key);
      } else if (e.key.endsWith('/')) {
        dirs.push({ key: e.key, path });
      } else {
        files.push({ key: e.key, path, size: e.size });
      }
    }

    for (const d of dirs) {
      try {
        await mkdir(d.path, { recursive: true });
      } catch {
        failed.push(d.key);
      }
    }

    const filesTotal = files.length;
    const total = files.every((f) => f.size !== undefined)
      ? files.reduce((sum, f) => sum + (f.size ?? 0), 0)
      : null;
    let filesDone = 0;
    let doneBytes = 0;
    const report = (current: number) => {
      try {
        args.onProgress?.({ filesDone, filesTotal, loaded: doneBytes + current, total });
      } catch {
        // progress is best-effort
      }
    };
    report(0);

    let count = 0;
    for (const f of files) {
      if (signal?.aborted) return err('Cancelled', 'Download cancelled');
      let last = 0;
      let r: Result<{ path: string }>;
      try {
        await mkdir(dirname(f.path), { recursive: true });
        r = await downloadObject(client, {
          bucket,
          key: f.key,
          destPath: f.path,
          signal,
          onProgress: (loaded) => {
            last = loaded;
            report(loaded);
          },
        });
      } catch (e) {
        r = toErr(e);
      }
      if (!r.ok) {
        if (r.error.code === 'Cancelled') return r;
        failed.push(f.key);
      } else {
        count++;
        doneBytes += f.size ?? last;
      }
      filesDone++;
      report(0);
    }
    return ok({ count, skipped, failed });
  } catch (e) {
    if (signal?.aborted || (e as { name?: string })?.name === 'AbortError') {
      return err('Cancelled', 'Download cancelled');
    }
    return toErr(e);
  }
}
