import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useTransfer } from '../../hooks/useTransfer';
import { notify } from '../../lib/notify';
import { humanErrorMessage, unwrap } from '../../lib/result';
import { parentPrefix } from '../../views/files/drag';
import {
  DownloadConflictDialogView,
  type DownloadConflictPolicy,
} from '../../views/files/DownloadConflictDialogView';
import { MoveDialogView, type FolderChild } from '../../views/files/MoveDialogView';
import { NameDialogView } from '../../views/files/NameDialogView';
import { UploadLinkDialogView } from '../../views/files/UploadLinkDialogView';
import { checkTarget, type FileOps, type KeysScope } from './useFileOps';

/** The one dialog that is open on the Files screen, if any. */
export type OpenDialog =
  | { kind: 'newFolder' }
  | { kind: 'rename'; key: string }
  | { kind: 'move'; keys: string[] }
  | { kind: 'uploadLink' }
  | { kind: 'downloadConflict'; keys: string[] }
  | null;

export interface FileDialogsProps {
  dialog: OpenDialog;
  accountId: string;
  bucket: string;
  prefix: string;
  ops: FileOps;
  onClose(): void;
  onKeysGone(keys: string[], scope: KeysScope): void;
  onTreeChanged(prefix: string): void;
  /** The conflict policy is chosen; go on to choosing the folder. */
  onDownloadMany(keys: string[], conflict: DownloadConflictPolicy): void;
}

/** The last path segment of a key, without its trailing slash. */
function nameOf(key: string): string {
  const trimmed = key.endsWith('/') ? key.slice(0, -1) : key;
  return trimmed.slice(trimmed.lastIndexOf('/') + 1);
}

/** Each dialog keeps its own request state in a host that mounts when the dialog opens, so it starts fresh. */
export function FileDialogs({ dialog, onClose, ...rest }: FileDialogsProps) {
  switch (dialog?.kind) {
    case 'newFolder':
      return <NameHost {...rest} mode="newFolder" onClose={onClose} />;
    case 'rename':
      return <NameHost {...rest} mode="rename" renameKey={dialog.key} onClose={onClose} />;
    case 'move':
      return <MoveHost {...rest} keys={dialog.keys} onClose={onClose} />;
    case 'uploadLink':
      return <UploadLinkHost {...rest} onClose={onClose} />;
    case 'downloadConflict':
      return <ConflictHost keys={dialog.keys} onDownloadMany={rest.onDownloadMany} onClose={onClose} />;
    default:
      return null;
  }
}

type HostProps = Omit<FileDialogsProps, 'dialog' | 'onDownloadMany'>;

function NameHost({
  mode,
  renameKey,
  accountId,
  bucket,
  prefix,
  onClose,
  onKeysGone,
  onTreeChanged,
}: HostProps & { mode: 'newFolder' | 'rename'; renameKey?: string }) {
  const { t } = useTranslation();
  const { createFolder, moveObject, moveFolder } = useTransfer(accountId, bucket);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (name: string) => {
    setBusy(true);
    setError(null);
    try {
      if (mode === 'newFolder' || renameKey === undefined) {
        await createFolder.mutateAsync({ prefix, name });
        onTreeChanged(prefix);
        notify.success(t('files.folderCreated'));
      } else {
        const parent = parentPrefix(renameKey);
        const folder = renameKey.endsWith('/');
        const dest = folder ? `${parent}${name}/` : `${parent}${name}`;
        const target = await checkTarget(accountId, bucket, dest);
        if (target.state !== 'free') {
          setBusy(false);
          setError(target.state === 'taken' ? t('files.alreadyExists', { name }) : target.message);
          return;
        }
        if (folder) {
          await moveFolder.mutateAsync({ sourcePrefix: renameKey, destPrefix: dest });
          onTreeChanged(parent);
        } else {
          await moveObject.mutateAsync({ sourceKey: renameKey, destKey: dest });
        }
        onKeysGone([renameKey], { accountId, bucket });
        notify.success(t('files.renamed'));
      }
      onClose();
    } catch (e) {
      setBusy(false);
      setError(humanErrorMessage(e));
    }
  };

  return (
    <NameDialogView
      open
      mode={mode}
      initial={renameKey === undefined ? '' : nameOf(renameKey)}
      busy={busy}
      error={error}
      onSubmit={(name) => void submit(name)}
      onClose={onClose}
    />
  );
}

function MoveHost({ keys, accountId, bucket, prefix, ops, onClose }: HostProps & { keys: string[] }) {
  const [busy, setBusy] = useState(false);

  const loadChildren = async (parent: string): Promise<FolderChild[]> => {
    const page = unwrap(await window.s3.listObjects({ accountId, bucket, prefix: parent }));
    // Whether a subfolder has folders of its own is only known once it is opened.
    return page.folders.map((folder) => ({ key: folder.prefix, label: nameOf(folder.prefix), hasChildren: true }));
  };

  return (
    <MoveDialogView
      open
      count={keys.length}
      bucket={bucket}
      currentPrefix={prefix}
      movedKeys={keys}
      loadChildren={loadChildren}
      busy={busy}
      error={null}
      onMove={(target) => {
        setBusy(true);
        void ops.move(keys, target).finally(onClose);
      }}
      onClose={onClose}
    />
  );
}

function UploadLinkHost({ accountId, bucket, prefix, onClose }: HostProps) {
  const { t } = useTranslation();
  const [fileName, setFileName] = useState('');
  const [expiry, setExpiry] = useState(3600);
  const [url, setUrl] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changed = (apply: () => void) => {
    apply();
    setUrl(null);
    setError(null);
  };

  const generate = async () => {
    setGenerating(true);
    setError(null);
    try {
      setUrl(unwrap(await window.s3.presignPut({ accountId, bucket, key: prefix + fileName.trim(), expiresIn: expiry })));
    } catch (e) {
      setError(humanErrorMessage(e));
    } finally {
      setGenerating(false);
    }
  };

  const copy = async () => {
    if (url === null) return;
    try {
      await navigator.clipboard.writeText(url);
      notify.success(t('files.uploadLink.copied'));
    } catch (e) {
      notify.fromError(t('files.uploadLink.copyFailed'), { message: e instanceof Error ? e.message : String(e) });
    }
  };

  return (
    <UploadLinkDialogView
      open
      prefix={prefix}
      fileName={fileName}
      onFileNameChange={(name) => changed(() => setFileName(name))}
      expiry={expiry}
      onExpiryChange={(seconds) => changed(() => setExpiry(seconds))}
      generating={generating}
      url={url}
      error={error}
      onGenerate={() => void generate()}
      onCopy={() => void copy()}
      onClose={onClose}
    />
  );
}

function ConflictHost({
  keys,
  onDownloadMany,
  onClose,
}: { keys: string[] } & Pick<FileDialogsProps, 'onDownloadMany' | 'onClose'>) {
  const [policy, setPolicy] = useState<DownloadConflictPolicy>('skip');
  return (
    <DownloadConflictDialogView
      open
      value={policy}
      onValueChange={setPolicy}
      onContinue={() => {
        onClose();
        onDownloadMany(keys, policy);
      }}
      onClose={onClose}
    />
  );
}
