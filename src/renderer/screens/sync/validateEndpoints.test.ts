import { describe, it, expect } from 'vitest';
import { validateEndpoints } from './validateEndpoints';

const ep = (accountId: string | null, bucket: string | null, prefix = '') => ({ accountId, bucket, prefix });

describe('validateEndpoints', () => {
  it('accepts different accounts or buckets', () => {
    expect(validateEndpoints(ep('a', 'x'), ep('b', 'x'))).toBeNull();
    expect(validateEndpoints(ep('a', 'x'), ep('a', 'y'))).toBeNull();
  });
  it('flags the same account, bucket and prefix as identical', () => {
    expect(validateEndpoints(ep('a', 'x', 'p/'), ep('a', 'x', 'p/'))).toBe('identical');
  });
  it('flags a prefix inside the other as overlap, in both directions', () => {
    expect(validateEndpoints(ep('a', 'x', 'p/'), ep('a', 'x', 'p/q/'))).toBe('overlap');
    expect(validateEndpoints(ep('a', 'x', 'p/q/'), ep('a', 'x', 'p/'))).toBe('overlap');
    expect(validateEndpoints(ep('a', 'x', 'p/'), ep('a', 'x', ''))).toBe('overlap');
  });
  it('accepts sibling prefixes', () => {
    expect(validateEndpoints(ep('a', 'x', 'p/'), ep('a', 'x', 'q/'))).toBeNull();
  });
  it('does not judge incomplete endpoints', () => {
    expect(validateEndpoints(ep('a', null), ep('a', null))).toBeNull();
    expect(validateEndpoints(ep(null, null), ep('a', 'x'))).toBeNull();
  });
});
