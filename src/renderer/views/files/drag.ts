/**
 * Drag payloads of the file list, shared by every view that takes them (the file list itself, its
 * breadcrumbs and the bucket tree), so a drop target never mistakes another drag for a move.
 */
import { readDragItems, readDroppedFiles } from '@noix-dev/brix-core';
import type { DroppedFile } from '../types';

/** The kind every entry of a file-list drag carries. */
export const ENTRY_KIND = 'files-entry';
/** The drag source id of the file list. */
export const DRAG_SOURCE = 'files-view';

/** The entry keys a brix drag from the file list carries, or `null` for any other drag (plain text included). */
export function draggedEntryKeys(event: DragEvent): string[] | null {
  const items = readDragItems(event)?.items;
  if (!items || !items.every((item) => item.kind === ENTRY_KIND)) return null;
  return items.map((item) => item.id);
}

/** The prefix an entry lives in: `docs/a.txt` → `docs/`, `docs/sub/` → `docs/`, `a.txt` → ``. */
export function parentPrefix(key: string): string {
  const trimmed = key.endsWith('/') ? key.slice(0, -1) : key;
  const slash = trimmed.lastIndexOf('/');
  return slash === -1 ? '' : trimmed.slice(0, slash + 1);
}

/**
 * Whether entries may move into `targetPrefix`: never into a dragged folder itself or anywhere in
 * its subtree, and not when every entry already lives there (the move would change nothing).
 */
export function canMoveInto(keys: string[], targetPrefix: string): boolean {
  if (keys.some((key) => key.endsWith('/') && targetPrefix.startsWith(key))) return false;
  return !keys.every((key) => parentPrefix(key) === targetPrefix);
}

/** Tree keys are `bucket` for a bucket row and `bucket/prefix/` for a folder row. */
export function splitTreeKey(key: string): { bucket: string; prefix: string } {
  const slash = key.indexOf('/');
  return slash === -1 ? { bucket: key, prefix: '' } : { bucket: key.slice(0, slash), prefix: key.slice(slash + 1) };
}

/**
 * Reads the desktop files of a drop and hands them on. Call it inside the drop handler: the
 * reader takes the transfer's entries before its first `await`, as the engine empties the list
 * once the handler returns. An empty drop calls nothing. The paths it could not read go to
 * `onUnreadable` (`''` for an item without a name), so the screen can say so.
 */
export function readDropFiles(
  event: DragEvent,
  onFiles: (files: DroppedFile[]) => void,
  onUnreadable: (paths: string[]) => void,
): void {
  readDroppedFiles(event, { folders: true })
    .then((dropped) => {
      if (dropped.files.length > 0) onFiles(dropped.files);
      if (dropped.unreadable.length > 0) onUnreadable(dropped.unreadable);
    })
    // The reader never rejects; should it, nothing of the drop was read.
    .catch(() => onUnreadable(['']));
}
