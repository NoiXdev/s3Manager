import type {
  AccountVM,
  BucketVM,
  CorsRuleVM,
  EntryVM,
  GrantVM,
  MetadataVM,
  ObjectVM,
  RetentionVM,
  TaskVM,
  VersionVM,
} from '../src/renderer/views/types';

export const accounts: AccountVM[] = [
  { id: 'acc-aws', label: 'Production AWS', provider: 'aws', region: 'eu-central-1' },
  {
    id: 'acc-hetzner',
    label: 'Hetzner Storage',
    provider: 'hetzner',
    endpoint: 'https://fsn1.your-objectstorage.com',
    region: 'fsn1',
  },
  {
    id: 'acc-custom',
    label: 'Local MinIO',
    provider: 'custom',
    endpoint: 'http://localhost:9000',
    region: 'us-east-1',
  },
];

export const buckets: Record<string, BucketVM[]> = {
  'acc-aws': [
    { name: 'prod-assets', objectLock: false, versioning: 'enabled' },
    { name: 'prod-backups', objectLock: true, versioning: 'enabled' },
    { name: 'prod-logs', objectLock: false, versioning: 'unversioned' },
  ],
  'acc-hetzner': [
    { name: 'media-archive', objectLock: false, versioning: 'suspended' },
    { name: 'website', objectLock: false, versioning: 'unversioned' },
  ],
  'acc-custom': [{ name: 'dev-sandbox', objectLock: false, versioning: 'unversioned' }],
};

const BASE_TIME = Date.UTC(2026, 0, 15, 8, 30, 0);

function iso(offsetMinutes: number): string {
  return new Date(BASE_TIME + offsetMinutes * 60_000).toISOString();
}

function object(key: string, size: number, offsetMinutes: number, storageClass = 'STANDARD'): EntryVM {
  return {
    key,
    name: key.slice(key.lastIndexOf('/') + 1),
    kind: 'object',
    size,
    lastModified: iso(offsetMinutes),
    storageClass,
  };
}

function folder(key: string): EntryVM {
  const trimmed = key.slice(0, -1);
  return {
    key,
    name: trimmed.slice(trimmed.lastIndexOf('/') + 1) + '/',
    kind: 'folder',
    size: null,
    lastModified: null,
  };
}

const fixedObjects: EntryVM[] = [
  object('Quartalsbericht Q3 (final).pdf', 2_480_113, 120),
  object('README.md', 1_204, 30),
  object('notes with spaces.txt', 512, 45),
  object('archive.tar.gz', 734_003_200, 300, 'GLACIER'),
  object('über/ä+b.txt', 42, 60),
  object('über/日本語 ファイル.txt', 77, 61),
  object('über/Straße #1 & 2.csv', 9_320, 62),
  object('docs/spec.pdf', 1_048_576, 200),
  object('docs/guide.md', 8_192, 210),
  object('docs/drafts/ideas.txt', 640, 220),
  object('images/logo.png', 18_432, 400),
  object('images/hero banner.jpg', 3_145_728, 410),
];

const logObjects: EntryVM[] = Array.from({ length: 5000 }, (_, i) =>
  object(`logs/app-${String(i).padStart(5, '0')}.log`, 1_024 + ((i * 7919) % 90_000), 1_000 + i),
);

const allObjects: EntryVM[] = [...fixedObjects, ...logObjects];

/** Direct children (folders first, then objects, each sorted by name) of a prefix. Deterministic. */
export function entries(prefix: string): EntryVM[] {
  const folders = new Map<string, EntryVM>();
  const objects: EntryVM[] = [];
  for (const obj of allObjects) {
    if (!obj.key.startsWith(prefix)) continue;
    const rest = obj.key.slice(prefix.length);
    const slash = rest.indexOf('/');
    if (slash === -1) {
      objects.push(obj);
    } else {
      const folderKey = prefix + rest.slice(0, slash + 1);
      if (!folders.has(folderKey)) folders.set(folderKey, folder(folderKey));
    }
  }
  const byName = (a: EntryVM, b: EntryVM) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  return [...[...folders.values()].sort(byName), ...objects.sort(byName)];
}

export const tasks: TaskVM[] = [
  { id: 't-queued', kind: 'upload', label: 'backup-2026-01.zip', state: 'queued', loaded: 0, total: 52_428_800 },
  { id: 't-running', kind: 'download', label: 'archive.tar.gz', state: 'running', loaded: 310_000_000, total: 734_003_200 },
  {
    id: 't-bulk',
    kind: 'download',
    label: 'docs/ (3 files)',
    state: 'running',
    loaded: 600_000,
    total: 1_057_408,
    filesDone: 1,
    filesTotal: 3,
  },
  { id: 't-done', kind: 'sync', label: 'docs/ -> prod-assets', state: 'done', loaded: 1_048_576, total: 1_048_576 },
  {
    id: 't-failed',
    kind: 'upload',
    label: 'hero banner.jpg',
    state: 'failed',
    loaded: 1_000_000,
    total: 3_145_728,
    error: 'Access denied',
  },
  { id: 't-cancelled', kind: 'download', label: 'Quartalsbericht Q3 (final).pdf', state: 'cancelled', loaded: 500_000, total: 2_480_113 },
];

/** A small stable hash of a key, so detail fixtures differ per object but never change between renders. */
function hashOf(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const CONTENT_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  md: 'text/markdown',
  txt: 'text/plain',
  csv: 'text/csv',
  log: 'text/plain',
  png: 'image/png',
  jpg: 'image/jpeg',
  gz: 'application/gzip',
};

/** The object's detail header: ETag and content type from the key, visibility true, false or unknown (`null`). */
export function objectDetail(entry: EntryVM): ObjectVM {
  const h = hashOf(entry.key);
  const extension = entry.name.slice(entry.name.lastIndexOf('.') + 1).toLowerCase();
  const visibility = [false, true, null, false][h % 4];
  return {
    ...entry,
    etag: `"${h.toString(16).padStart(8, '0')}${hashOf(entry.key + '#').toString(16).padStart(8, '0')}"`,
    contentType: CONTENT_TYPES[extension] ?? 'application/octet-stream',
    public: visibility,
  };
}

/** 6 to 19 versions, newest first: the first is the latest; one delete marker where the hash says so. */
export function versionsOf(entry: EntryVM): VersionVM[] {
  const h = hashOf(entry.key);
  const count = 6 + (h % 14);
  const base = Date.parse(entry.lastModified ?? '2026-01-15T08:30:00.000Z');
  return Array.from({ length: count }, (_, i) => ({
    id: `${(hashOf(`${entry.key}@${i}`) >>> 0).toString(36)}${i}`.padEnd(12, 'x'),
    lastModified: new Date(base - i * 86_400_000).toISOString(),
    size: Math.max(1, (entry.size ?? 0) - i * 137),
    latest: i === 0,
    deleteMarker: i === 2 && h % 3 === 0,
  }));
}

/** The owner always; the public-read grant for objects whose visibility is public. */
export function grantsOf(entry: EntryVM): GrantVM[] {
  const grants: GrantVM[] = [{ grantee: `owner-${hashOf(entry.key).toString(16)}`, type: 'canonical', permission: 'FULL_CONTROL', displayName: 'Bucket owner' }];
  if (objectDetail(entry).public === true) {
    grants.push({ grantee: 'http://acs.amazonaws.com/groups/global/AllUsers', type: 'group', permission: 'READ' });
  }
  if (hashOf(entry.key) % 5 === 0) grants.push({ grantee: 'ops@example.com', type: 'email', permission: 'READ_ACP' });
  return grants;
}

/** Two to six custom pairs. */
export function metadataOf(entry: EntryVM): MetadataVM {
  const h = hashOf(entry.key);
  const names = ['author', 'team', 'source', 'checksum', 'ticket', 'note'];
  return {
    contentType: objectDetail(entry).contentType,
    cacheControl: h % 2 === 0 ? 'max-age=3600' : '',
    contentDisposition: h % 3 === 0 ? `attachment; filename="${entry.name}"` : '',
    custom: names.slice(0, 2 + (h % 5)).map((key, i) => ({ key, value: `${key}-${(h >>> i) % 1000}` })),
  };
}

/** Retention only matters in a lock bucket; there it is none, governance or compliance by key. */
export function retentionOf(entry: EntryVM): RetentionVM {
  const h = hashOf(entry.key);
  const mode = ([null, 'GOVERNANCE', 'COMPLIANCE'] as const)[h % 3];
  return {
    mode,
    until: mode === null ? null : new Date(Date.UTC(2099, h % 12, 1 + (h % 27))).toISOString(),
    legalHold: [false, true, null][(h >>> 3) % 3],
  };
}

/** CORS rules per bucket: none, one or two, fixed by name. */
export function corsRulesOf(bucketName: string): CorsRuleVM[] {
  const assets: CorsRuleVM = {
    allowedOrigins: ['https://app.example.com', 'https://staging.example.com'],
    allowedMethods: ['GET', 'HEAD'],
    allowedHeaders: ['*'],
    exposeHeaders: ['ETag', 'x-amz-request-id'],
    maxAgeSeconds: 3600,
  };
  const upload: CorsRuleVM = {
    allowedOrigins: ['https://app.example.com'],
    allowedMethods: ['PUT', 'POST', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposeHeaders: [],
    maxAgeSeconds: null,
  };
  if (bucketName === 'prod-assets') return [assets, upload];
  if (bucketName === 'prod-backups') return [upload];
  if (bucketName === 'media-archive') return [{ ...assets, allowedOrigins: ['*'] }];
  return [];
}

/** Default Object Lock retention; only the lock bucket has one. */
export function objectLockOf(bucketName: string): { mode: 'GOVERNANCE' | 'COMPLIANCE' | null; period: number | null; unit: 'Days' | 'Years' } {
  if (bucketName === 'prod-backups') return { mode: 'COMPLIANCE', period: 1, unit: 'Years' };
  return { mode: null, period: null, unit: 'Days' };
}
