import { describe, expect, it } from 'vitest';
import { DEFAULT_BOOT, parentOf, parseMockUrl } from './urlState';

describe('parseMockUrl', () => {
  it('keeps the old default without a path or query', () => {
    expect(parseMockUrl('/', '')).toEqual(DEFAULT_BOOT);
    expect(parseMockUrl('', '')).toEqual(DEFAULT_BOOT);
  });

  it('reads the section from the first path segment', () => {
    expect(parseMockUrl('/dashboard', '').section).toBe('dashboard');
    expect(parseMockUrl('/bucket-settings', '').section).toBe('bucketSettings');
    expect(parseMockUrl('/accounts/', '').section).toBe('accounts');
  });

  it('opens the object detail on the tab the path names', () => {
    expect(parseMockUrl('/files/detail', '').detailTab).toBe('details');
    expect(parseMockUrl('/files/detail-versions', '').detailTab).toBe('versions');
    expect(parseMockUrl('/files/detail-retention', '').detailTab).toBe('retention');
  });

  it('opens dialogs, the task tray and per-screen tabs', () => {
    expect(parseMockUrl('/files/upload-link', '').filesDialog).toBe('uploadLink');
    expect(parseMockUrl('/files/move', '').filesDialog).toBe('move');
    expect(parseMockUrl('/files/create-bucket', '').createBucket).toBe(true);
    expect(parseMockUrl('/files/tasks', '').tasksOpen).toBe(true);
    expect(parseMockUrl('/bucket-settings/cors-json', '')).toMatchObject({ bucketTab: 'cors', corsMode: 'json' });
    expect(parseMockUrl('/bucket-settings/object-lock', '').bucketTab).toBe('objectLock');
    expect(parseMockUrl('/sync/bucket-preview', '')).toMatchObject({ syncTab: 'bucket', syncStage: 'preview' });
    expect(parseMockUrl('/sync/local', '').syncTab).toBe('local');
    expect(parseMockUrl('/accounts/import', '').accountsDialog).toBe('import');
    expect(parseMockUrl('/dashboard/loaded', '').dashboardLoaded).toBe(true);
  });

  it('only applies a sub-path to its own section', () => {
    const boot = parseMockUrl('/accounts/detail-versions', '');
    expect(boot.section).toBe('accounts');
    expect(boot.detailTab).toBeNull();
  });

  it('falls back to the default for an unknown section or sub-path', () => {
    expect(parseMockUrl('/nowhere/at-all', '')).toEqual(DEFAULT_BOOT);
    expect(parseMockUrl('/sync/sideways', '')).toEqual({ ...DEFAULT_BOOT, section: 'sync' });
  });

  it('reads language, mode, data state, control bar and location from the query', () => {
    const boot = parseMockUrl('/files', '?lang=de&mode=dark&state=empty&controls=off&bucket=prod-backups&prefix=docs/&object=docs/spec.pdf');
    expect(boot).toMatchObject({
      language: 'de',
      mode: 'dark',
      mockState: 'empty',
      controls: false,
      bucket: 'prod-backups',
      prefix: 'docs/',
      object: 'docs/spec.pdf',
    });
  });

  it('ignores query values it does not know', () => {
    const boot = parseMockUrl('/files', '?lang=xx&mode=sepia&state=odd&controls=maybe&bucket=');
    expect(boot).toMatchObject({ language: 'en', mode: null, mockState: 'ready', controls: true, bucket: null });
  });
});

describe('parentOf', () => {
  it('returns the folder of a key, or the root', () => {
    expect(parentOf('docs/drafts/ideas.txt')).toBe('docs/drafts/');
    expect(parentOf('README.md')).toBe('');
  });
});
