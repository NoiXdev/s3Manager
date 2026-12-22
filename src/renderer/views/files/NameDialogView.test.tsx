import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from '../../i18n';
import { BrixProviders } from '../../brix/BrixProviders';
import '../accounts/testSupport';
import { NameDialogView, type NameDialogViewProps } from './NameDialogView';

const t = (key: string, opts: Record<string, unknown> = {}): string => i18n.t(key, opts);

function setup(over: Partial<NameDialogViewProps> = {}) {
  const props: NameDialogViewProps = {
    open: true,
    mode: 'newFolder',
    initial: '',
    busy: false,
    error: null,
    onSubmit: vi.fn(),
    onClose: vi.fn(),
    ...over,
  };
  render(
    <BrixProviders language="en">
      <NameDialogView {...props} />
    </BrixProviders>,
  );
  return props;
}

const field = () => screen.getByRole('textbox', { name: t('transfer.name') });

describe('NameDialogView', () => {
  it('titles a new folder and submits the trimmed name', async () => {
    const props = setup();
    expect(screen.getByRole('dialog', { name: t('files.newFolder') })).toBeInTheDocument();
    const create = screen.getByRole('button', { name: t('files.create') });
    expect(create).toBeDisabled();
    await userEvent.type(field(), '  über a+b ');
    await userEvent.click(create);
    expect(props.onSubmit).toHaveBeenCalledWith('über a+b');
  });

  it('refuses a name with a slash', async () => {
    const props = setup();
    await userEvent.type(field(), 'a/b{Enter}');
    expect(screen.getByRole('button', { name: t('files.create') })).toBeDisabled();
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('seeds rename from initial and disables submit while the name is unchanged', async () => {
    const props = setup({ mode: 'rename', initial: 'report.pdf' });
    expect(screen.getByRole('dialog', { name: t('files.renameTitle', { name: 'report.pdf' }) })).toBeInTheDocument();
    expect(field()).toHaveValue('report.pdf');
    const rename = screen.getByRole('button', { name: t('files.rename') });
    expect(rename).toBeDisabled();
    await userEvent.type(field(), ' {Enter}');
    expect(props.onSubmit).not.toHaveBeenCalled();
    await userEvent.clear(field());
    await userEvent.type(field(), 'final.pdf{Enter}');
    expect(props.onSubmit).toHaveBeenCalledWith('final.pdf');
  });

  it('shows the error and marks the submit button busy', () => {
    setup({ busy: true, error: 'AccessDenied', initial: 'x' });
    expect(screen.getByText('AccessDenied')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('files.create') })).toHaveAttribute('aria-busy', 'true');
  });

  it('closes via Cancel', async () => {
    const props = setup();
    await userEvent.click(screen.getByRole('button', { name: t('common.cancel') }));
    expect(props.onClose).toHaveBeenCalled();
  });
});
