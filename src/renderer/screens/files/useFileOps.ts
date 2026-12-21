import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { notify } from '../../lib/notify';
import { canMoveInto, parentPrefix } from '../../views/files/drag';

export interface FileOpsCallbacks {
  /** The keys that were moved away or deleted; the navigation drops them from selection and detail. */
  onKeysGone(keys: string[]): void;
  /** A tree level (`''` = bucket root) whose folders changed. */
  onTreeChanged(prefix: string): void;
}

export interface FileOps {
  move(keys: string[], targetPrefix: string): Promise<void>;
  remove(keys: string[]): Promise<void>;
}

type Settled = { ok: true } | { ok: false; message: string };

/** One IPC call as success or failure; a rejected call counts as a failed result. */
async function settle(call: () => Promise<{ ok: boolean; error?: { code: string; message: string } }>): Promise<Settled> {
  try {
    const r = await call();
    if (r.ok) return { ok: true };
    return { ok: false, message: r.error ? `${r.error.code}: ${r.error.message}` : '' };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

const isFolder = (key: string) => key.endsWith('/');
const baseName = (key: string) => key.slice(parentPrefix(key).length);

/**
 * Bulk move and delete over the single-entry channels. Every entry is attempted; afterwards one toast
 * sums up, and only the entries that really went are reported gone.
 */
export function useFileOps(accountId: string | null, bucket: string | null, callbacks: FileOpsCallbacks): FileOps {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { onKeysGone, onTreeChanged } = callbacks;

  const run = useCallback(
    async (
      keys: string[],
      call: (key: string) => Promise<{ ok: boolean; error?: { code: string; message: string } }>,
      failedTitle: (counts: { failed: number; total: number }) => string,
      doneTitle: string,
      treeLevels: (done: string[]) => string[],
    ) => {
      if (accountId === null || bucket === null || keys.length === 0) return;
      const results: { key: string; result: Settled }[] = [];
      for (const key of keys) results.push({ key, result: await settle(() => call(key)) });
      const done = results.filter((r) => r.result.ok).map((r) => r.key);
      const failures = results.flatMap((r) => (r.result.ok ? [] : [r.result.message]));
      // Moves and deletes reshape the listing even partly; the tree only shows folders.
      void qc.invalidateQueries({ queryKey: ['objects', accountId, bucket] });
      if (done.length > 0) {
        onKeysGone(done);
        for (const prefix of new Set(treeLevels(done))) onTreeChanged(prefix);
      }
      if (failures.length > 0) notify.error(failedTitle({ failed: failures.length, total: keys.length }), failures[0] || undefined);
      else notify.success(doneTitle);
    },
    [accountId, bucket, qc, onKeysGone, onTreeChanged],
  );

  const move = useCallback(
    (keys: string[], targetPrefix: string) => {
      const movable = keys.filter((key) => canMoveInto([key], targetPrefix));
      return run(
        movable,
        (key) =>
          isFolder(key)
            ? window.s3.moveFolder({
                accountId: accountId!,
                bucket: bucket!,
                sourcePrefix: key,
                destPrefix: `${targetPrefix}${baseName(key)}`,
              })
            : window.s3.moveObject({ accountId: accountId!, bucket: bucket!, sourceKey: key, destKey: targetPrefix + baseName(key) }),
        (counts) => t('files.moveSomeFailed', counts),
        t('transfer.moved'),
        (done) => {
          const folders = done.filter(isFolder);
          return folders.length === 0 ? [] : [targetPrefix, ...folders.map(parentPrefix)];
        },
      );
    },
    [run, accountId, bucket, t],
  );

  const remove = useCallback(
    (keys: string[]) =>
      run(
        keys,
        (key) =>
          isFolder(key)
            ? window.s3.deleteFolder({ accountId: accountId!, bucket: bucket!, prefix: key })
            : window.s3.deleteObject({ accountId: accountId!, bucket: bucket!, key }),
        (counts) => t('files.deleteSomeFailed', counts),
        t('files.deleted'),
        (done) => done.filter(isFolder).map(parentPrefix),
      ),
    [run, accountId, bucket, t],
  );

  return { move, remove };
}
