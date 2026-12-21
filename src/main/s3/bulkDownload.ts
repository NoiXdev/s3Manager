import { lstat, mkdir } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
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

/** What to do when a target file already exists, or another file of the same run maps to it. */
export const CONFLICT_POLICIES = ['skip', 'overwrite', 'keepBoth'] as const;
export type ConflictPolicy = (typeof CONFLICT_POLICIES)[number];

export interface BulkDownloadArgs {
  bucket: string;
  conflict: ConflictPolicy;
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
  /** Keys whose target already existed or collided with an earlier file of this run (handled per policy). */
  conflicts: string[];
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

/** `/d/name.ext` → `/d/name (n).ext`; dotfiles and extension-less names get ` (n)` appended. */
export function keepBothName(path: string, n: number): string {
  const base = basename(path);
  const ext = extname(base);
  const stem = ext ? base.slice(0, -ext.length) : base;
  return join(dirname(path), `${stem} (${n})${ext}`);
}

/** Identity of a local path for collision checks: NFC, and lower-cased where the file system usually ignores case. */
export function collisionKey(path: string, platform: NodeJS.Platform = process.platform): string {
  const nfc = path.normalize('NFC');
  return platform === 'darwin' || platform === 'win32' ? nfc.toLowerCase() : nfc;
}

async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch {
    return false;
  }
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
    const conflicts: string[] = [];
    const dirs: { key: string; path: string }[] = [];
    const files: { key: string; path: string; size?: number }[] = [];
    const seen = new Set<string>();
    const taken = new Set<string>();
    const isTaken = async (p: string) => taken.has(collisionKey(p)) || (await exists(p));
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
        let target = path;
        if (await isTaken(path)) {
          conflicts.push(e.key);
          if (args.conflict === 'skip') continue;
          if (args.conflict === 'keepBoth') {
            let n = 1;
            while (await isTaken(keepBothName(path, n))) n++;
            target = keepBothName(path, n);
          }
        }
        taken.add(collisionKey(target));
        files.push({ key: e.key, path: target, size: e.size });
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
    return ok({ count, skipped, failed, conflicts });
  } catch (e) {
    if (signal?.aborted || (e as { name?: string })?.name === 'AbortError') {
      return err('Cancelled', 'Download cancelled');
    }
    return toErr(e);
  }
}
