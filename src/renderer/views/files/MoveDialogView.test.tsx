import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from '../../i18n';
import { BrixProviders } from '../../brix/BrixProviders';
import '../accounts/testSupport';
import { MoveDialogView, type MoveDialogViewProps, type FolderChild } from './MoveDialogView';

const t = (key: string, opts: Record<string, unknown> = {}): string => i18n.t(key, opts);

const FOLDERS: Record<string, FolderChild[]> = {
  '': [
    { key: 'docs/', label: 'docs', hasChildren: true },
    { key: 'media/', label: 'media', hasChildren: false },
    { key: 'über a+b/', label: 'über a+b', hasChildren: false },
  ],
  'docs/': [{ key: 'docs/old/', label: 'old', hasChildren: false }],
};

function setup(over: Partial<MoveDialogViewProps> = {}) {
  const props: MoveDialogViewProps = {
    open: true,
    count: 1,
    bucket: 'prod-logs',
    currentPrefix: 'docs/',
    movedKeys: ['docs/report.pdf'],
    loadChildren: vi.fn(async (prefix: string) => FOLDERS[prefix] ?? []),
    busy: false,
    error: null,
    onMove: vi.fn(),
    onClose: vi.fn(),
    ...over,
  };
  render(
    <BrixProviders language="en">
      <MoveDialogView {...props} />
    </BrixProviders>,
  );
  return props;
}

/** The tree row labelled `label` (an open row's accessible name also takes in its children). */
function row(label: string): HTMLElement {
  const el = screen
    .getAllByText(label)
    .map((node) => node.closest<HTMLElement>('[role="treeitem"]'))
    .find((node): node is HTMLElement => node !== null);
  if (!el) throw new Error(`no row ${label}`);
  return el;
}

const moveHere = () => screen.getByRole('button', { name: t('transfer.moveHere') });

describe('MoveDialogView', () => {
  it('titles a single move with its name and loads the bucket root', async () => {
    const props = setup();
    expect(screen.getByRole('dialog', { name: t('transfer.moveTitle', { name: 'report.pdf' }) })).toBeInTheDocument();
    await waitFor(() => expect(row('media')).toBeInTheDocument());
    expect(props.loadChildren).toHaveBeenCalledWith('');
    expect(row('prod-logs')).toBeInTheDocument();
  });

  it('titles a multi-move with the count', () => {
    setup({ count: 3, movedKeys: ['docs/a', 'docs/b', 'docs/c/'] });
    expect(screen.getByRole('dialog', { name: t('transfer.moveManyTitle', { count: 3 }) })).toBeInTheDocument();
  });

  it('moves into a picked folder, keys unchanged', async () => {
    const props = setup();
    await waitFor(() => expect(row('über a+b')).toBeInTheDocument());
    expect(moveHere()).toBeDisabled();
    await userEvent.click(row('über a+b'));
    expect(moveHere()).toBeEnabled();
    await userEvent.click(moveHere());
    expect(props.onMove).toHaveBeenCalledWith('über a+b/');
  });

  it('moves to the bucket root', async () => {
    const props = setup();
    await userEvent.click(row('prod-logs'));
    await userEvent.click(moveHere());
    expect(props.onMove).toHaveBeenCalledWith('');
  });

  it('loads children of a folder when it opens', async () => {
    const props = setup({ currentPrefix: '' , movedKeys: ['x.txt'] });
    await waitFor(() => expect(row('docs')).toBeInTheDocument());
    row('docs').focus();
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(row('old')).toBeInTheDocument());
    expect(props.loadChildren).toHaveBeenCalledWith('docs/');
  });

  it('does not allow the current prefix', async () => {
    const props = setup();
    await waitFor(() => expect(row('docs')).toBeInTheDocument());
    await userEvent.click(row('docs'));
    expect(moveHere()).toBeDisabled();
    expect(props.onMove).not.toHaveBeenCalled();
  });

  it("does not allow a moved folder or anything in its subtree", async () => {
    const props = setup({ currentPrefix: '', movedKeys: ['docs/'] });
    await waitFor(() => expect(row('docs')).toBeInTheDocument());
    await userEvent.click(row('docs'));
    expect(moveHere()).toBeDisabled();
    row('docs').focus();
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(row('old')).toBeInTheDocument());
    await userEvent.click(row('old'));
    expect(moveHere()).toBeDisabled();
    expect(props.onMove).not.toHaveBeenCalled();
  });

  it('shows a load failure on the folder row', async () => {
    setup({ loadChildren: vi.fn(async () => Promise.reject(new Error('denied'))) });
    expect((await screen.findAllByText(/could not be loaded/i)).length).toBeGreaterThan(0);
  });

  it('shows the error and marks Move busy', async () => {
    setup({ busy: true, error: 'AccessDenied' });
    expect(screen.getByText('AccessDenied')).toBeInTheDocument();
    expect(moveHere()).toHaveAttribute('aria-busy', 'true');
  });
});
