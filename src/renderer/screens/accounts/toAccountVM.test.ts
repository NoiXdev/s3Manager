import { describe, it, expect } from 'vitest';
import { toAccountVM, toProviderId } from './toAccountVM';

const base = { id: 'a', label: 'Prod', region: 'eu-central-1', accessKeyId: 'AK', forcePathStyle: false, createdAt: 1 };

describe('toAccountVM', () => {
  it('maps the provider ids to the view model', () => {
    expect(toAccountVM({ ...base, provider: 'amazon-s3' }).provider).toBe('aws');
    expect(toAccountVM({ ...base, provider: 'hetzner' }).provider).toBe('hetzner');
    expect(toAccountVM({ ...base, provider: 'custom' }).provider).toBe('custom');
  });

  it('carries id, label and region, and the endpoint only when set', () => {
    expect(toAccountVM({ ...base, provider: 'amazon-s3' })).toEqual({
      id: 'a',
      label: 'Prod',
      provider: 'aws',
      region: 'eu-central-1',
    });
    expect(toAccountVM({ ...base, provider: 'custom', endpoint: 'https://s3.example.com' })).toEqual({
      id: 'a',
      label: 'Prod',
      provider: 'custom',
      region: 'eu-central-1',
      endpoint: 'https://s3.example.com',
    });
  });
});

describe('toProviderId', () => {
  it('is the inverse of the provider mapping', () => {
    expect(toProviderId('aws')).toBe('amazon-s3');
    expect(toProviderId('hetzner')).toBe('hetzner');
    expect(toProviderId('custom')).toBe('custom');
  });
});
