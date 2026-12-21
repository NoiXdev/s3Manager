import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TreeNavRow } from '@noix-dev/brix-react';
import { BrixProviders } from '../../brix/BrixProviders';
import type { AccountVM, TaskVM } from '../types';
import { AppShellView, type AppShellViewProps } from './AppShellView';

const accounts: AccountVM[] = [
  { id: 'a1', label: 'Production AWS', provider: 'aws', region: 'eu-central-1' },
  { id: 'a2', label: 'Hetzner Storage', provider: 'hetzner', region: 'fsn1' },
];

const tree: TreeNavRow[] = [
  { key: 'media', label: 'media', unloaded: true },
  { key: 'website', label: 'website', unloaded: true },
];

function renderShell(overrides: Partial<AppShellViewProps> = {}) {
  const props: AppShellViewProps = {
    accounts,
    accountId: 'a1',
    onAccountChange: vi.fn(),
    tree,
    onTreeSelect: vi.fn(),
    onTreeLoadChildren: vi.fn(),
    onTreeDrop: vi.fn(),
    section: 'files',
    onSectionChange: vi.fn(),
    tasks: [],
    taskHandlers: {
      onCancel: vi.fn(),
      onRetry: vi.fn(),
      onRemove: vi.fn(),
      onClearFinished: vi.fn(),
    },
    children: <p>section content</p>,
    ...overrides,
  };
  render(
    <BrixProviders language="en">
      <AppShellView {...props} />
    </BrixProviders>,
  );
  return props;
}

// jsdom lacks the layout APIs Radix Select calls when its list opens.
Element.prototype.scrollIntoView ??= () => undefined;
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => undefined;

describe('AppShellView', () => {
  it('renders the section items and no bucket-scoped items', () => {
    renderShell();
    const nav = screen.getByRole('navigation', { name: /main/i });
    for (const name of ['Dashboard', 'Files', 'Sync', 'Accounts', 'Settings']) {
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument();
    }
    for (const name of [/cors/i, /object lock/i, /versioning/i]) {
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument();
    }
    expect(screen.getByText('section content')).toBeInTheDocument();
  });

  it('renders the logo and app title above the account select', () => {
    renderShell();
    expect(screen.getByText('S3 Manager')).toBeInTheDocument();
  });

  it('calls onAccountChange when another account is chosen', async () => {
    const props = renderShell();
    await userEvent.click(screen.getByRole('combobox', { name: 'Account' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Hetzner Storage' }));
    expect(props.onAccountChange).toHaveBeenCalledWith('a2');
  });

  it('puts the bucket tree before the section nav', () => {
    renderShell();
    const tree = screen.getByRole('tree');
    const link = screen.getByRole('link', { name: 'Dashboard' });
    expect(tree.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('marks the current section', () => {
    renderShell({ section: 'sync' });
    expect(screen.getByRole('link', { name: 'Sync' })).toHaveAttribute('aria-current', 'page');
  });

  it('calls onSectionChange when a section item is pressed', async () => {
    const props = renderShell();
    await userEvent.click(screen.getByRole('link', { name: 'Sync' }));
    expect(props.onSectionChange).toHaveBeenCalledWith('sync');
  });

  it('asks for the children of a bucket row when it opens', async () => {
    const props = renderShell();
    screen.getByRole('treeitem', { name: 'media' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(props.onTreeLoadChildren).toHaveBeenCalledWith('media');
  });

  it('selects a tree row by key', async () => {
    const props = renderShell();
    await userEvent.click(screen.getByRole('treeitem', { name: 'website' }));
    expect(props.onTreeSelect).toHaveBeenCalledWith('website');
  });

  it('shows a running task in the tray', async () => {
    const tasks: TaskVM[] = [
      { id: 't1', kind: 'download', label: 'archive.tar.gz', state: 'running', loaded: 10, total: 100 },
    ];
    renderShell({ tasks });
    await userEvent.click(screen.getByRole('button', { name: /1 running/i }));
    expect(screen.getByText('archive.tar.gz')).toBeInTheDocument();
  });

  it('offers the callers tree row actions in the row menu', async () => {
    const handler = vi.fn();
    renderShell({ treeRowActions: (row) => [{ label: 'Bucket settings', handler: () => handler(row.key) }] });
    const row = screen.getByText('media');
    await userEvent.pointer({ keys: '[MouseRight]', target: row });
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Bucket settings' }));
    expect(handler).toHaveBeenCalledWith('media');
  });
});
