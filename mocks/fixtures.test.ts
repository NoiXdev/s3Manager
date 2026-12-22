import { describe, expect, it } from 'vitest';
import { accounts, buckets, entries, grantsOf, metadataOf, objectDetail, retentionOf, tasks, versionsOf } from './fixtures';

describe('mock fixtures', () => {
  it('lists 5000 objects under logs/', () => {
    expect(entries('logs/')).toHaveLength(5000);
  });

  it('includes special-character entries at the root', () => {
    const root = entries('');
    expect(root.some((e) => e.kind === 'folder' && e.key === 'über/')).toBe(true);
    expect(root.some((e) => e.kind === 'object' && e.name === 'Quartalsbericht Q3 (final).pdf')).toBe(true);
    expect(entries('über/').some((e) => e.key === 'über/ä+b.txt')).toBe(true);
  });

  it('keeps every key under the requested prefix', () => {
    for (const prefix of ['', 'logs/', 'über/', 'docs/']) {
      for (const e of entries(prefix)) expect(e.key.startsWith(prefix)).toBe(true);
    }
  });

  it('is deterministic', () => {
    expect(entries('logs/')).toEqual(entries('logs/'));
  });

  it('provides one account per provider, buckets per account and a task per state', () => {
    expect(accounts.map((a) => a.provider).sort()).toEqual(['aws', 'custom', 'hetzner']);
    for (const a of accounts) expect(buckets[a.id]?.length).toBeGreaterThan(0);
    expect(new Set(tasks.map((t) => t.state))).toEqual(
      new Set(['queued', 'running', 'done', 'failed', 'cancelled']),
    );
  });
});

describe('detail fixtures', () => {
  const entry = entries('logs/')[3];

  it('is deterministic per key and differs across keys', () => {
    expect(objectDetail(entry)).toEqual(objectDetail(entry));
    expect(versionsOf(entry)).toEqual(versionsOf(entry));
    const other = entries('logs/')[4];
    expect(objectDetail(other).etag).not.toBe(objectDetail(entry).etag);
  });

  it('gives each object enough versions to fill the detail column, the first being latest', () => {
    for (const e of entries('logs/').slice(0, 50)) {
      const versions = versionsOf(e);
      expect(versions.length).toBeGreaterThanOrEqual(6);
      expect(versions[0].latest).toBe(true);
      expect(versions.filter((v) => v.latest)).toHaveLength(1);
    }
  });

  it('covers the visibility, marker, retention and legal hold variants across the logs', () => {
    const sample = entries('logs/').slice(0, 200);
    expect(new Set(sample.map((e) => objectDetail(e).public))).toEqual(new Set([true, false, null]));
    expect(sample.some((e) => versionsOf(e).some((v) => v.deleteMarker))).toBe(true);
    expect(new Set(sample.map((e) => retentionOf(e).mode))).toEqual(new Set([null, 'GOVERNANCE', 'COMPLIANCE']));
    expect(new Set(sample.map((e) => retentionOf(e).legalHold))).toEqual(new Set([true, false, null]));
  });

  it('has unique custom metadata keys and a grant for the owner', () => {
    for (const e of entries('logs/').slice(0, 50)) {
      const keys = metadataOf(e).custom.map((row) => row.key);
      expect(new Set(keys).size).toBe(keys.length);
      expect(grantsOf(e)[0].permission).toBe('FULL_CONTROL');
    }
  });
});
