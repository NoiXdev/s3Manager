import type { AccountVM, BucketVM, EntryVM, TaskVM } from '../src/renderer/views/types';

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
