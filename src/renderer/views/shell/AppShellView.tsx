import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FrameSidebar,
  NavItem,
  NavSection,
  NavSidebar,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  TaskTray,
  TreeNav,
  TreeNavSection,
  type RowMenuAction,
  type TaskItem,
  type TreeNavRow,
} from '@noix-dev/brix-react';
import { AppLogo } from '../../components/AppLogo';
import { formatBytes } from '../../lib/format';
import type { AccountVM, Section, TaskVM } from '../types';

export interface AppShellViewProps {
  accounts: AccountVM[];
  accountId: string | null;
  onAccountChange(id: string): void;
  /** Top rows are buckets (key = bucket name); folders use `bucket/prefix/`. */
  tree: TreeNavRow[];
  currentTreeKey?: string;
  onTreeSelect(key: string): void;
  onTreeLoadChildren(key: string): void;
  onTreeDrop(key: string, event: DragEvent): void;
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

function toTaskItem(task: TaskVM): TaskItem {
  const readout =
    task.total === null
      ? task.loaded > 0
        ? formatBytes(task.loaded)
        : undefined
      : `${formatBytes(task.loaded)} / ${formatBytes(task.total)}`;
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
  tree,
  currentTreeKey,
  onTreeSelect,
  onTreeLoadChildren,
  onTreeDrop,
  treeRowActions,
  section,
  onSectionChange,
  tasks,
  taskHandlers,
  children,
}: AppShellViewProps) {
  const { t } = useTranslation();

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
              <Select value={accountId ?? undefined} onValueChange={onAccountChange}>
                <SelectTrigger aria-label={t('shell.account')}>
                  <SelectValue placeholder={t('shell.account')} />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((account) => (
                    <SelectItem key={account.id} value={account.id}>
                      {account.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        >
          <TreeNavSection title={t('shell.buckets')}>
            <TreeNav
              rows={tree}
              current={currentTreeKey}
              onSelect={onTreeSelect}
              onLoadChildren={onTreeLoadChildren}
              actions={treeRowActions}
              canDrop={() => true}
              onDrop={({ key, event }) => onTreeDrop(key, event)}
            />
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
            items={tasks.map(toTaskItem)}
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
