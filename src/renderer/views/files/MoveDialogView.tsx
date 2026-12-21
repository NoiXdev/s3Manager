import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Callout, Dialog, TreeNav, type TreeNavRow } from '@noix-dev/brix-react';
import { canMoveInto } from './drag';

/** One subfolder as the parent lists it: its prefix (`docs/old/`), its name, and whether it has subfolders. */
export interface FolderChild {
  key: string;
  label: string;
  hasChildren: boolean;
}

export interface MoveDialogViewProps {
  open: boolean;
  /** How many entries move. */
  count: number;
  bucket: string;
  /** The prefix the moved entries live in; moving there would change nothing. */
  currentPrefix: string;
  /** The keys that move; a folder key (ending in `/`) rules out its own subtree as a target. */
  movedKeys: string[];
  /** The subfolders of a prefix (`''` is the bucket root). */
  loadChildren(prefix: string): Promise<FolderChild[]>;
  busy: boolean;
  error: string | null;
  onMove(targetPrefix: string): void;
  onClose(): void;
}

/** Tree keys: `/` + prefix, so the bucket root (`''`) has a key of its own and no prefix collides with it. */
const treeKey = (prefix: string) => `/${prefix}`;
const prefixOf = (key: string) => key.slice(1);

/** Mounted fresh each time `open` turns true, so the tree and the pick start over. */
export function MoveDialogView({ open, ...rest }: MoveDialogViewProps) {
  return open ? <MoveDialogBody {...rest} /> : null;
}

function nameOf(key: string): string {
  const trimmed = key.endsWith('/') ? key.slice(0, -1) : key;
  return trimmed.slice(trimmed.lastIndexOf('/') + 1);
}

function MoveDialogBody({
  count,
  bucket,
  currentPrefix,
  movedKeys,
  loadChildren,
  busy,
  error,
  onMove,
  onClose,
}: Omit<MoveDialogViewProps, 'open'>) {
  const { t } = useTranslation();
  const [loaded, setLoaded] = useState<Record<string, FolderChild[]>>({});
  const [failed, setFailed] = useState<Record<string, true>>({});
  const [target, setTarget] = useState<string | null>(null);
  const pending = useRef(new Set<string>());
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = (prefix: string) => {
    if (pending.current.has(prefix)) return;
    pending.current.add(prefix);
    setFailed((prev) => {
      const next = { ...prev };
      delete next[prefix];
      return next;
    });
    loadChildren(prefix)
      .then((children) => {
        if (alive.current) setLoaded((prev) => ({ ...prev, [prefix]: children }));
      })
      .catch(() => {
        if (alive.current) setFailed((prev) => ({ ...prev, [prefix]: true }));
      })
      .finally(() => pending.current.delete(prefix));
  };

  // The root is open from the start, so its folders load at once (the body mounts fresh per open).
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    load('');
  });

  const allowed = (prefix: string) => prefix !== currentPrefix && canMoveInto(movedKeys, prefix);

  const rows = (() => {
    const out: TreeNavRow[] = [];
    const add = (prefix: string, label: string, parentKey: string | null, hasChildren: boolean) => {
      const children = loaded[prefix];
      out.push({
        key: treeKey(prefix),
        parentKey,
        label,
        disabled: !allowed(prefix),
        unloaded: hasChildren && children === undefined,
        loadError: failed[prefix] === true,
      });
      for (const child of children ?? []) add(child.key, child.label, treeKey(prefix), child.hasChildren);
    };
    add('', bucket, null, true);
    return out;
  })();

  const title =
    count === 1 && movedKeys.length > 0
      ? t('transfer.moveTitle', { name: nameOf(movedKeys[0]) })
      : t('transfer.moveManyTitle', { count });

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            disabled={target === null || !allowed(target)}
            loading={busy}
            onClick={() => {
              if (target !== null && allowed(target)) onMove(target);
            }}
          >
            {t('transfer.moveHere')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="border-border h-64 overflow-auto rounded-md border p-1">
          <TreeNav
            aria-label={bucket}
            rows={rows}
            defaultOpen={[treeKey('')]}
            current={target === null ? undefined : treeKey(target)}
            onSelect={(key) => setTarget(prefixOf(key))}
            onLoadChildren={(key) => load(prefixOf(key))}
          />
        </div>
        {error !== null && <Callout tone="danger">{error}</Callout>}
      </div>
    </Dialog>
  );
}
