import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from '../../i18n';
import { BrixProviders } from '../../brix/BrixProviders';
import '../accounts/testSupport';
import { DownloadConflictDialogView, type DownloadConflictDialogViewProps } from './DownloadConflictDialogView';

const t = (key: string): string => i18n.t(key);

function setup(over: Partial<DownloadConflictDialogViewProps> = {}) {
  const props: DownloadConflictDialogViewProps = {
    open: true,
    value: 'skip',
    onValueChange: vi.fn(),
    onContinue: vi.fn(),
    onClose: vi.fn(),
    ...over,
  };
  render(
    <BrixProviders language="en">
      <DownloadConflictDialogView {...props} />
    </BrixProviders>,
  );
  return props;
}

describe('DownloadConflictDialogView', () => {
  it('offers skip, overwrite and keep both, with the value chosen', () => {
    setup({ value: 'overwrite' });
    const group = screen.getByRole('radiogroup', { name: t('files.downloadConflict.label') });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: t('files.downloadConflict.overwrite') })).toBeChecked();
    expect(screen.getByRole('radio', { name: t('files.downloadConflict.skip') })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: t('files.downloadConflict.keepBoth') })).toBeInTheDocument();
  });

  it('reports a change and continues', async () => {
    const props = setup();
    await userEvent.click(screen.getByRole('radio', { name: t('files.downloadConflict.keepBoth') }));
    expect(props.onValueChange).toHaveBeenCalledWith('keepBoth');
    await userEvent.click(screen.getByRole('button', { name: t('files.downloadConflict.continue') }));
    expect(props.onContinue).toHaveBeenCalled();
  });
});
