import nodePath from 'node:path';

type PlatformPath = typeof nodePath.posix;

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

/**
 * Whether one path segment is a safe local name on every platform (object keys are portable, so the
 * Windows rules apply everywhere): not a Windows-reserved device name (with or without extension),
 * not ending in `.` or a space (which also rules out `.` and `..`), and no `:` or NUL.
 */
export function isPortableSegment(segment: string): boolean {
  if (RESERVED.test(segment)) return false;
  if (segment.endsWith('.') || segment.endsWith(' ')) return false;
  return !segment.includes(':') && !segment.includes('\0');
}

/**
 * Maps an object key to a local path under `destDir`, or null when it is unsafe:
 * the key is outside `basePrefix`, the relative part is empty or starts with `/`,
 * a segment is not portable (see `isPortableSegment`), or the resolved path is not
 * strictly inside `destDir` (e.g. `../` traversal). Backslashes are ordinary characters
 * (not separators) under POSIX semantics. `path` is injectable to test win32 semantics.
 */
export function safeLocalPath(
  destDir: string,
  basePrefix: string,
  key: string,
  path: PlatformPath = nodePath,
): string | null {
  if (!key.startsWith(basePrefix)) return null;
  const rel = key.slice(basePrefix.length);
  if (rel === '' || rel.startsWith('/')) return null;
  const segments = rel.split(path.sep === '\\' ? /[\\/]/ : '/');
  if (!segments.every((s) => s === '' || isPortableSegment(s))) return null;
  const root = path.resolve(destDir);
  const full = path.resolve(root, rel);
  const back = path.relative(root, full);
  if (back === '' || back === '..' || back.startsWith('..' + path.sep) || path.isAbsolute(back)) return null;
  return full;
}
