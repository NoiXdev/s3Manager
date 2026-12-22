import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { dragHasFiles } from '@noix-dev/brix-core';
import {
  Button,
  FrameSidebar,
  NavItem,
  NavSection,
  NavSidebar,
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  TaskTray,
  TreeNav,
  TreeNavSection,
  type RowMenuAction,
  type TaskItem,
  type TreeNavRow,
} from '@noix-dev/brix-react';
import { AppLogo } from '../shared/AppLogo';
import { formatBytes } from '../../lib/format';
import { canMoveInto, draggedEntryKeys, readDropFiles, splitTreeKey } from '../files/drag';
import type { AccountVM, DroppedFile, Section, TaskVM } from '../types';

export interface AppShellViewProps {
  accounts: AccountVM[];
  accountId: string | null;
  onAccountChange(id: string): void;
  /** The account select's trailing "Add account" entry. */
  onAddAccount(): void;
  /** "Create bucket" under the bucket tree, shown while an account is chosen. */
  onCreateBucket(): void;
  /** Top rows are buckets (key = bucket name); folders use `bucket/prefix/`. */
  tree: TreeNavRow[];
  /** The current row; its bucket is the only one whose rows take drops. */
  currentTreeKey?: string;
  onTreeSelect(key: string): void;
  onTreeLoadChildren(key: string): void;
  /** File-list entries dropped on a row of the current bucket; `targetPrefix` is `''` for the bucket row. */
  onTreeMove(keys: string[], targetPrefix: string): void;
  /** Desktop files dropped on a row of the current bucket. */
  onTreeDropFiles(files: DroppedFile[], targetPrefix: string): void;
  /** Paths of a desktop drop on the tree that could not be read (`''` for an unnamed item). */
  onTreeUnreadableFiles(paths: string[]): void;
  /** Extra row menu entries for a tree row (the tree adds its own "Move"). */
  treeRowActions?: (row: TreeNavRow) => RowMenuAction[];
  section: Section;
  onSectionChange(section: Section): void;
  tasks: TaskVM[];
  taskHandlers: {
    onCancel(id: string): void;
    onRetry(id: string): void;
    onRemove(id: string): void;
    onClearFinished(): void;
  };
  children: ReactNode;
}

const NAV_SECTIONS: { section: Section; labelKey: string }[] = [
  { section: 'dashboard', labelKey: 'nav.dashboard' },
  { section: 'files', labelKey: 'nav.files' },
  { section: 'sync', labelKey: 'nav.sync' },
  { section: 'accounts', labelKey: 'nav.accounts' },
  { section: 'settings', labelKey: 'nav.settings' },
];

/** The account select's value for its trailing "Add account" entry; no account id looks like it. */
const ADD_ACCOUNT = '\u0000add-account';

/** A done task leaves the tray this long after it finished (failed and cancelled ones stay for Retry). */
export const TASK_CLEAR_DONE_AFTER_MS = 10_000;

function toTaskItem(task: TaskVM, t: TFunction): TaskItem {
  const bytes =
    task.total === null
      ? task.loaded > 0
        ? formatBytes(task.loaded)
        : undefined
      : `${formatBytes(task.loaded)} / ${formatBytes(task.total)}`;
  const files =
    task.filesDone !== undefined && task.filesTotal !== undefined
      ? t('shell.taskFiles', { done: task.filesDone, total: task.filesTotal })
      : undefined;
  const readout = files !== undefined && bytes !== undefined ? `${files} · ${bytes}` : (files ?? bytes);
  return {
    id: task.id,
    name: task.label,
    state: task.state,
    value: task.total === null ? null : task.loaded,
    max: task.total ?? undefined,
    readout,
    error: task.error,
    kind: task.kind === 'sync' ? undefined : task.kind,
  };
}

export function AppShellView({
  accounts,
  accountId,
  onAccountChange,
  onAddAccount,
  onCreateBucket,
  tree,
  currentTreeKey,
  onTreeSelect,
  onTreeLoadChildren,
  onTreeMove,
  onTreeDropFiles,
  onTreeUnreadableFiles,
  treeRowActions,
  section,
  onSectionChange,
  tasks,
  taskHandlers,
  children,
}: AppShellViewProps) {
  const { t } = useTranslation();
  const currentBucket = currentTreeKey === undefined ? null : splitTreeKey(currentTreeKey).bucket;

  /**
   * A row takes desktop files or a file-list drag, only within the current bucket, never into a
   * dragged folder or its subtree; anything else (plain text, other lists) is refused.
   */
  const treeTakes = (rowKey: string, event: DragEvent): boolean => {
    const { bucket, prefix } = splitTreeKey(rowKey);
    if (bucket !== currentBucket) return false;
    if (dragHasFiles(event)) return true;
    const keys = draggedEntryKeys(event);
    return keys !== null && canMoveInto(keys, prefix);
  };

  const onTreeRowDrop = (rowKey: string, event: DragEvent) => {
    if (!treeTakes(rowKey, event)) return;
    const { prefix } = splitTreeKey(rowKey);
    const keys = draggedEntryKeys(event);
    if (keys !== null) onTreeMove(keys, prefix);
    else readDropFiles(event, (files) => onTreeDropFiles(files, prefix), onTreeUnreadableFiles);
  };

  return (
    <FrameSidebar
      className="h-screen"
      nav={
        <NavSidebar
          aria-label={t('shell.mainNav')}
          top={() => (
            <div className="flex flex-col gap-3 px-3 pt-3">
              <div className="flex items-center gap-2 px-1">
                <AppLogo className="size-6" />
                <span className="text-sm font-semibold">{t('app.title')}</span>
              </div>
              <Select
                value={accountId ?? undefined}
                onValueChange={(value) => (value === ADD_ACCOUNT ? onAddAccount() : onAccountChange(value))}
              >
                <SelectTrigger className="w-full" aria-label={t('shell.account')}>
                  <SelectValue placeholder={t('shell.account')} />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((account) => (
                    <SelectItem key={account.id} value={account.id}>
                      {account.label}
                    </SelectItem>
                  ))}
                  {accounts.length > 0 && <SelectSeparator />}
                  <SelectItem value={ADD_ACCOUNT}>{t('accounts.quickAdd')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          footer={
            <p className="text-muted-foreground px-3 py-2 text-xs">
              {t('app.copyright', { year: new Date().getFullYear() })}
            </p>
          }
        >
          <TreeNavSection title={t('shell.buckets')}>
            <TreeNav
              rows={tree}
              current={currentTreeKey}
              onSelect={onTreeSelect}
              onLoadChildren={onTreeLoadChildren}
              actions={treeRowActions}
              canDrop={(row, event) => treeTakes(row.key, event)}
              onDrop={({ key, event }) => onTreeRowDrop(key, event)}
            />
            {accountId !== null && (
              <Button size="sm" variant="ghost" className="mt-1 w-full justify-start" onClick={onCreateBucket}>
                {t('buckets.quickCreate')}
              </Button>
            )}
          </TreeNavSection>
          <NavSection>
            {NAV_SECTIONS.map(({ section: target, labelKey }) => (
              <NavItem
                key={target}
                to={`#${target}`}
                current={section === target || (target === 'files' && section === 'bucketSettings')}
                onNavigate={(_to, event) => {
                  event.preventDefault();
                  onSectionChange(target);
                }}
              >
                {t(labelKey)}
              </NavItem>
            ))}
          </NavSection>
        </NavSidebar>
      }
      footer={
        <div className="border-border flex justify-end border-t px-3 py-1">
          <TaskTray
            label={t('shell.tasks')}
            items={tasks.map((task) => toTaskItem(task, t))}
            grouped
            clearDoneAfter={TASK_CLEAR_DONE_AFTER_MS}
            onCancel={taskHandlers.onCancel}
            onRetry={taskHandlers.onRetry}
            onRemove={taskHandlers.onRemove}
            onClearFinished={taskHandlers.onClearFinished}
          />
        </div>
      }
    >
      {children}
    </FrameSidebar>
  );
}
