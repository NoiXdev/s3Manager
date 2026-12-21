import { describe, expect, it } from 'vitest';
import { accounts, buckets, entries, tasks } from './fixtures';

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
