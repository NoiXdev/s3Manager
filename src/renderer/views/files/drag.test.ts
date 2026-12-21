import { describe, it, expect } from 'vitest';
import { writeDragItems } from '@noix-dev/brix-core';
import { canMoveInto, draggedEntryKeys, DRAG_SOURCE, ENTRY_KIND, parentPrefix, splitTreeKey } from './drag';

/** A DataTransfer stand-in that keeps what a drag writes, for jsdom. */
function fakeTransfer() {
  const data = new Map<string, string>();
  return {
    get types() {
      return [...data.keys()];
    },
    setData: (type: string, value: string) => void data.set(type, value),
    getData: (type: string) => data.get(type) ?? '',
    clearData: () => data.clear(),
    effectAllowed: 'all',
  };
}

const dropOf = (dataTransfer: ReturnType<typeof fakeTransfer>) => ({ type: 'drop', dataTransfer }) as unknown as DragEvent;

describe('draggedEntryKeys', () => {
  it('reads the keys of a files-view entry drag', () => {
    const transfer = fakeTransfer();
    writeDragItems({ dataTransfer: transfer } as unknown as DragEvent, {
      source: DRAG_SOURCE,
      items: [{ id: 'über/a b+c.txt', kind: ENTRY_KIND, label: 'a b+c.txt' }],
    });
    expect(draggedEntryKeys(dropOf(transfer))).toEqual(['über/a b+c.txt']);
  });

  it('refuses items of another kind and plain-text drags', () => {
    const other = fakeTransfer();
    writeDragItems({ dataTransfer: other } as unknown as DragEvent, {
      source: 'elsewhere',
      items: [{ id: 'x', kind: 'task', label: 'x' }],
    });
    expect(draggedEntryKeys(dropOf(other))).toBeNull();
    const text = fakeTransfer();
    text.setData('text/plain', 'docs/readme.md');
    expect(draggedEntryKeys(dropOf(text))).toBeNull();
  });
});

describe('parentPrefix', () => {
  it('gives the prefix an entry lives in', () => {
    expect(parentPrefix('a.txt')).toBe('');
    expect(parentPrefix('docs/a.txt')).toBe('docs/');
    expect(parentPrefix('docs/sub/')).toBe('docs/');
    expect(parentPrefix('docs/')).toBe('');
  });
});

describe('canMoveInto', () => {
  it('refuses a dragged folder itself and any prefix inside its subtree', () => {
    expect(canMoveInto(['docs/'], 'docs/')).toBe(false);
    expect(canMoveInto(['docs/'], 'docs/sub/')).toBe(false);
    expect(canMoveInto(['a.txt', 'docs/'], 'docs/sub/deep/')).toBe(false);
  });
  it('refuses a move that changes nothing (every key already lives there)', () => {
    expect(canMoveInto(['docs/a.txt', 'docs/b/'], 'docs/')).toBe(false);
  });
  it('accepts a sibling folder, an ancestor and the bucket root', () => {
    expect(canMoveInto(['docs/a.txt'], 'media/')).toBe(true);
    expect(canMoveInto(['docs/sub/a.txt'], 'docs/')).toBe(true);
    expect(canMoveInto(['docs/a.txt'], '')).toBe(true);
    expect(canMoveInto(['docs/'], 'docsextra/')).toBe(true);
  });
});

describe('splitTreeKey', () => {
  it('splits bucket rows and folder rows', () => {
    expect(splitTreeKey('media')).toEqual({ bucket: 'media', prefix: '' });
    expect(splitTreeKey('media/photos/2026/')).toEqual({ bucket: 'media', prefix: 'photos/2026/' });
  });
});
