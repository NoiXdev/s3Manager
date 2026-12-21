import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { initialNav, type NavState } from '../navigation';
import { refreshKeys, useF5Refresh } from './useF5Refresh';

const base: NavState = { ...initialNav, accountId: 'a1', bucket: 'b1', prefix: 'img/' };

describe('refreshKeys', () => {
  it('files: listing, buckets and the current tree level', () => {
    expect(refreshKeys({ ...base, section: 'files' })).toEqual([
      ['objects', 'a1', 'b1', 'img/'],
      ['buckets', 'a1'],
      ['tree', 'a1', 'b1', 'img/'],
    ]);
  });

  it('files with an open object: adds its detail queries and the bucket lock config', () => {
    expect(refreshKeys({ ...base, section: 'files', openKey: 'img/x.png' })).toEqual([
      ['objects', 'a1', 'b1', 'img/'],
      ['buckets', 'a1'],
      ['tree', 'a1', 'b1', 'img/'],
      ['objectMetadata', 'a1', 'b1', 'img/x.png'],
      ['objectVisibility', 'a1', 'b1', 'img/x.png'],
      ['objectVersions', 'a1', 'b1', 'img/x.png'],
      ['objectAcl', 'a1', 'b1', 'img/x.png'],
      ['editableMetadata', 'a1', 'b1', 'img/x.png'],
      ['objectRetention', 'a1', 'b1', 'img/x.png'],
      ['objectLegalHold', 'a1', 'b1', 'img/x.png'],
      ['objectLock', 'a1', 'b1'],
    ]);
  });

  it('files without a bucket: only the account buckets; without an account: nothing', () => {
    expect(refreshKeys({ ...base, section: 'files', bucket: null })).toEqual([['buckets', 'a1']]);
    expect(refreshKeys({ ...base, section: 'files', accountId: null, bucket: null })).toEqual([]);
  });

  it('bucketSettings: CORS, versioning and Object Lock of the bucket', () => {
    const keys = refreshKeys({ ...base, section: 'bucketSettings' });
    expect(keys).toHaveLength(3);
    expect(keys).toContainEqual(['objectLock', 'a1', 'b1']);
    expect(refreshKeys({ ...base, section: 'bucketSettings', bucket: null })).toEqual([]);
  });

  it('dashboard, accounts, sync, settings', () => {
    expect(refreshKeys({ ...base, section: 'dashboard' })).toEqual([['accounts'], ['buckets']]);
    expect(refreshKeys({ ...base, section: 'accounts' })).toEqual([['accounts']]);
    expect(refreshKeys({ ...base, section: 'sync' })).toEqual([['accounts'], ['buckets']]);
    expect(refreshKeys({ ...base, section: 'settings' })).toEqual([['settings'], ['appInfo']]);
  });
});

function setup(nav: NavState) {
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries').mockResolvedValue();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const hook = renderHook(({ n }) => useF5Refresh(n), { wrapper, initialProps: { n: nav } });
  return { invalidate, ...hook };
}

function press(init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key: 'F5', bubbles: true, cancelable: true, ...init });
  window.dispatchEvent(event);
  return event;
}

describe('useF5Refresh', () => {
  it('prevents the reload and invalidates exactly the screen keys, one call each', () => {
    const { invalidate } = setup({ ...base, section: 'accounts' });
    const event = press();
    expect(event.defaultPrevented).toBe(true);
    expect(invalidate.mock.calls).toEqual([[{ queryKey: ['accounts'] }]]);
  });

  it('uses the latest nav without re-attaching the listener', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const { invalidate, rerender } = setup({ ...base, section: 'accounts' });
    rerender({ n: { ...base, section: 'settings' } });
    press();
    expect(invalidate.mock.calls).toEqual([[{ queryKey: ['settings'] }], [{ queryKey: ['appInfo'] }]]);
    expect(add.mock.calls.filter(([type]) => type === 'keydown')).toHaveLength(1);
    add.mockRestore();
  });

  it.each([
    ['ctrl', { ctrlKey: true }],
    ['meta', { metaKey: true }],
    ['shift', { shiftKey: true }],
    ['alt', { altKey: true }],
    ['auto-repeat', { repeat: true }],
  ])('does nothing on F5 with %s', (_name, init) => {
    const { invalidate } = setup({ ...base, section: 'accounts' });
    const event = press(init);
    expect(invalidate).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it('ignores other keys', () => {
    const { invalidate } = setup({ ...base, section: 'accounts' });
    press({ key: 'F6' });
    expect(invalidate).not.toHaveBeenCalled();
  });

  it.each(['dialog', 'alertdialog'])('does nothing while a %s is open', (role) => {
    const { invalidate } = setup({ ...base, section: 'accounts' });
    const el = document.createElement('div');
    el.setAttribute('role', role);
    document.body.appendChild(el);
    press();
    el.remove();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('removes the listener on unmount', () => {
    const { invalidate, unmount } = setup({ ...base, section: 'accounts' });
    unmount();
    press();
    expect(invalidate).not.toHaveBeenCalled();
  });
});
