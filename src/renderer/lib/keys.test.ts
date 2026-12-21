import { describe, it, expect } from 'vitest';
import { baseName } from './keys';

describe('baseName', () => {
  it('returns the final segment for files, folders, and top-level items', () => {
    expect(baseName('images/logo.png')).toBe('logo.png');
    expect(baseName('images/old/')).toBe('old');
    expect(baseName('logo.png')).toBe('logo.png');
    expect(baseName('old/')).toBe('old');
  });
});
