import { describe, it, expect } from 'vitest';
import { initialNav, navReducer, type NavState } from './navigation';

const deep: NavState = {
  ...initialNav,
  accountId: 'a',
  bucket: 'b',
  prefix: 'x/',
  selectedKeys: ['x/1'],
  openKey: 'x/1',
};

describe('navReducer', () => {
  it('account clears bucket, prefix, selection and open object', () => {
    expect(navReducer(deep, { type: 'account', accountId: 'c' })).toEqual({ ...initialNav, accountId: 'c' });
  });
  it('bucket clears prefix, selection, open object and switches to files', () => {
    const s = navReducer({ ...deep, section: 'sync' }, { type: 'bucket', bucket: 'z' });
    expect(s).toEqual({ ...initialNav, accountId: 'a', bucket: 'z', section: 'files' });
  });
  it('prefix clears selection and open object', () => {
    const s = navReducer(deep, { type: 'prefix', prefix: 'y/' });
    expect(s).toEqual({ ...deep, prefix: 'y/', selectedKeys: [], openKey: null });
  });
  it('prefix to the same prefix returns the same state', () => {
    expect(navReducer(deep, { type: 'prefix', prefix: 'x/' })).toBe(deep);
  });
  it('accountRemoved of the current account behaves like account null', () => {
    expect(navReducer(deep, { type: 'accountRemoved', accountId: 'a' })).toEqual(
      navReducer(deep, { type: 'account', accountId: null }),
    );
    expect(navReducer(deep, { type: 'accountRemoved', accountId: 'a' }).accountId).toBeNull();
  });
  it('accountRemoved of another account returns the same state', () => {
    expect(navReducer(deep, { type: 'accountRemoved', accountId: 'other' })).toBe(deep);
  });
  it('keysGone removes keys from the selection and closes the open object', () => {
    const s = navReducer({ ...deep, selectedKeys: ['x/1', 'x/2'] }, { type: 'keysGone', accountId: 'a', bucket: 'b', keys: ['x/1'] });
    expect(s.selectedKeys).toEqual(['x/2']);
    expect(s.openKey).toBeNull();
  });
  it('keysGone closes the open object when a containing folder is gone', () => {
    const s = navReducer({ ...deep, openKey: 'x/a.txt', selectedKeys: [] }, { type: 'keysGone', accountId: 'a', bucket: 'b', keys: ['x/'] });
    expect(s.openKey).toBeNull();
  });
  it('keysGone keeps the open object when unrelated (same state)', () => {
    expect(navReducer(deep, { type: 'keysGone', accountId: 'a', bucket: 'b', keys: ['q'] })).toBe(deep);
    const s = navReducer({ ...deep, openKey: 'x/ab' }, { type: 'keysGone', accountId: 'a', bucket: 'b', keys: ['x/a'] });
    expect(s.openKey).toBe('x/ab');
  });
  it('keysGone drops selected keys under a gone folder', () => {
    const s = navReducer(
      { ...deep, openKey: null, selectedKeys: ['x/', 'x/a.txt', 'xy/b.txt', 'y.txt'] },
      { type: 'keysGone', accountId: 'a', bucket: 'b', keys: ['x/'] },
    );
    expect(s.selectedKeys).toEqual(['xy/b.txt', 'y.txt']);
  });
  it('keysGone of another bucket or account returns the same state', () => {
    expect(navReducer(deep, { type: 'keysGone', accountId: 'a', bucket: 'other', keys: ['x/1'] })).toBe(deep);
    expect(navReducer(deep, { type: 'keysGone', accountId: 'c', bucket: 'b', keys: ['x/1'] })).toBe(deep);
  });
  it('switching the account on the bucket settings goes to files, which has no bucket to show', () => {
    const s = navReducer({ ...deep, section: 'bucketSettings' }, { type: 'account', accountId: 'c' });
    expect(s).toMatchObject({ section: 'files', accountId: 'c', bucket: null });
  });
  it('removing the current account on the bucket settings goes to files', () => {
    const s = navReducer({ ...deep, section: 'bucketSettings' }, { type: 'accountRemoved', accountId: 'a' });
    expect(s).toMatchObject({ section: 'files', accountId: null, bucket: null });
  });
  it('switching the account elsewhere keeps the section', () => {
    expect(navReducer({ ...deep, section: 'sync' }, { type: 'account', accountId: 'c' }).section).toBe('sync');
  });
  it('a null bucket on the bucket settings goes to files', () => {
    expect(navReducer({ ...deep, section: 'bucketSettings' }, { type: 'bucket', bucket: null }).section).toBe('files');
  });
  it('openBucketSettings opens the cors tab and keeps the account', () => {
    const s = navReducer({ ...deep, bucketTab: 'versioning' }, { type: 'openBucketSettings', bucket: 'b2' });
    expect(s).toMatchObject({ accountId: 'a', bucket: 'b2', section: 'bucketSettings', bucketTab: 'cors' });
  });
});
