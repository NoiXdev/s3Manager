import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@noix-dev/brix-core', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
import { toast } from '@noix-dev/brix-core';
import { notify } from './notify';

beforeEach(() => vi.clearAllMocks());

describe('notify', () => {
  it('shows a success toast', () => {
    notify.success('Done');
    expect(toast.success).toHaveBeenCalledWith('Done');
  });
  it('shows an error toast with an optional message', () => {
    notify.error('Failed', 'why');
    expect(toast.error).toHaveBeenCalledWith('Failed', 'why');
    notify.error('Failed');
    expect(toast.error).toHaveBeenLastCalledWith('Failed', null);
  });
  it('shows a warning toast with an optional message', () => {
    notify.warning('Careful', 'details');
    expect(toast.warning).toHaveBeenCalledWith('Careful', 'details');
    notify.warning('Careful');
    expect(toast.warning).toHaveBeenLastCalledWith('Careful', null);
  });
  it('fromError joins code and message', () => {
    notify.fromError('Upload failed', { code: 'AccessDenied', message: 'no' });
    expect(toast.error).toHaveBeenCalledWith('Upload failed', 'AccessDenied: no');
  });
  it('fromError uses the bare message without a code', () => {
    notify.fromError('Upload failed', { message: 'boom' });
    expect(toast.error).toHaveBeenCalledWith('Upload failed', 'boom');
  });
});
