import { describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from '../../i18n';
import { BrixProviders } from '../../brix/BrixProviders';
import type { BucketVM } from '../types';
import { BucketSettingsView, type BucketSettingsProps } from './BucketSettingsView';
import { serializeCorsRules } from './corsJson';

// Radix primitives call these; jsdom lacks them.
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver;
}
if (typeof Element.prototype.scrollIntoView !== 'function') Element.prototype.scrollIntoView = () => undefined;
if (typeof Element.prototype.hasPointerCapture !== 'function') Element.prototype.hasPointerCapture = () => false;

const t = (key: string): string => i18n.t(key);

const RULES = [
  {
    allowedOrigins: ['https://app.example.com'],
    allowedMethods: ['GET', 'PUT'],
    allowedHeaders: ['*'],
    exposeHeaders: ['ETag'],
    maxAgeSeconds: 3600,
  },
];

const PLAIN: BucketVM = { name: 'prod-logs', objectLock: false, versioning: 'unversioned' };

function setup(over: Partial<BucketSettingsProps> = {}, bucket: BucketVM = PLAIN) {
  const props: BucketSettingsProps = {
    bucket,
    tab: 'cors',
    onTabChange: vi.fn(),
    onBack: vi.fn(),
    cors: { rules: RULES, mode: 'form', json: serializeCorsRules(RULES), jsonError: null },
    onCorsChange: vi.fn(),
    onCorsSave: vi.fn(),
    onCorsClear: vi.fn(),
    onVersioningChange: vi.fn(),
    objectLock: { mode: 'GOVERNANCE', period: 30, unit: 'Days' },
    onObjectLockSave: vi.fn(),
    onObjectLockRemove: vi.fn(),
    ...over,
  };
  render(
    <BrixProviders language="en">
      <BucketSettingsView {...props} />
    </BrixProviders>,
  );
  return props;
}

describe('BucketSettingsView', () => {
  it('shows the bucket name and goes back to the files', async () => {
    const props = setup();
    expect(screen.getByRole('heading', { name: new RegExp(PLAIN.name) })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t('bucketSettings.back') }));
    expect(props.onBack).toHaveBeenCalled();
  });

  it('reports a tab change', async () => {
    const props = setup();
    await userEvent.click(screen.getByRole('tab', { name: t('versioning.title') }));
    expect(props.onTabChange).toHaveBeenCalledWith('versioning');
  });

  describe('CORS', () => {
    it('serialises the rules when switching to JSON', async () => {
      const props = setup();
      await userEvent.click(screen.getByRole('radio', { name: t('cors.modeJson') }));
      expect(props.onCorsChange).toHaveBeenCalledWith({
        rules: RULES,
        mode: 'json',
        json: serializeCorsRules(RULES),
      });
    });

    it('draws a code editor named cors.jsonAria in JSON mode', async () => {
      setup({ cors: { rules: RULES, mode: 'json', json: serializeCorsRules(RULES), jsonError: null } });
      expect(await screen.findByRole('textbox', { name: t('cors.jsonAria') })).toBeInTheDocument();
    });

    it('shows a JSON error and disables Save', () => {
      setup({ cors: { rules: RULES, mode: 'json', json: '[', jsonError: { code: 'invalidJson', detail: 'nope' } } });
      expect(screen.getByText(t('cors.jsonError.invalidJson').replace('{{detail}}', 'nope'))).toBeInTheDocument();
      expect(screen.getByRole('button', { name: t('cors.save') })).toBeDisabled();
      expect(screen.getByRole('radio', { name: t('cors.modeForm') })).toBeDisabled();
    });

    it('edits a rule through the form and adds and removes rules', async () => {
      const props = setup();
      await userEvent.click(screen.getByRole('checkbox', { name: 'POST' }));
      expect(props.onCorsChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ rules: [{ ...RULES[0], allowedMethods: ['GET', 'PUT', 'POST'] }] }),
      );
      await userEvent.click(screen.getByRole('button', { name: t('cors.addRule') }));
      expect(vi.mocked(props.onCorsChange).mock.lastCall![0].rules).toHaveLength(2);
      await userEvent.click(screen.getByRole('button', { name: t('cors.rule.removeAria') }));
      expect(vi.mocked(props.onCorsChange).mock.lastCall![0].rules).toEqual([]);
    });

    it('asks before clearing all rules', async () => {
      const props = setup();
      await userEvent.click(screen.getByRole('button', { name: t('cors.clearAll') }));
      const dialog = await screen.findByRole('alertdialog');
      expect(dialog).toHaveAccessibleName(t('cors.clearConfirm'));
      expect(props.onCorsClear).not.toHaveBeenCalled();
      await userEvent.click(within(dialog).getByRole('button', { name: t('cors.clearConfirmLabel') }));
      expect(props.onCorsClear).toHaveBeenCalled();
    });

    it('saves', async () => {
      const props = setup();
      await userEvent.click(screen.getByRole('button', { name: t('cors.save') }));
      expect(props.onCorsSave).toHaveBeenCalled();
    });
  });

  describe('versioning', () => {
    it('enables an unversioned bucket without asking', async () => {
      const props = setup({ tab: 'versioning' });
      expect(screen.getByText(t('versioning.note'))).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: t('versioning.enable') }));
      expect(props.onVersioningChange).toHaveBeenCalledWith('enabled');
    });

    it('asks before suspending', async () => {
      const props = setup({ tab: 'versioning' }, { ...PLAIN, versioning: 'enabled' });
      await userEvent.click(screen.getByRole('button', { name: t('versioning.suspend') }));
      const dialog = await screen.findByRole('alertdialog');
      expect(dialog).toHaveAccessibleName(t('versioning.suspendConfirm'));
      expect(props.onVersioningChange).not.toHaveBeenCalled();
      await userEvent.click(within(dialog).getByRole('button', { name: t('versioning.suspendConfirmLabel') }));
      expect(props.onVersioningChange).toHaveBeenCalledWith('suspended');
    });

    it('offers no Enable or Suspend while a change is in flight', () => {
      setup({ tab: 'versioning', versioningBusy: true });
      expect(screen.getByRole('button', { name: t('versioning.enable') })).toBeDisabled();
      cleanup();
      setup({ tab: 'versioning', versioningBusy: true }, { ...PLAIN, versioning: 'enabled' });
      expect(screen.getByRole('button', { name: t('versioning.suspend') })).toBeDisabled();
    });

    it('offers Enable on a suspended bucket', async () => {
      const props = setup({ tab: 'versioning' }, { ...PLAIN, versioning: 'suspended' });
      await userEvent.click(screen.getByRole('button', { name: t('versioning.enable') }));
      expect(props.onVersioningChange).toHaveBeenCalledWith('enabled');
    });
  });

  describe('Object Lock', () => {
    it('shows only a notice on a bucket without Object Lock', () => {
      setup({ tab: 'objectLock' });
      expect(screen.getByText(t('objectLock.notEnabled'))).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: t('common.save') })).not.toBeInTheDocument();
      expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    });

    it('saves the default retention with a valid period', async () => {
      const props = setup({ tab: 'objectLock' }, { ...PLAIN, objectLock: true });
      await userEvent.click(screen.getByRole('radio', { name: t('objectLock.modeCompliance') }));
      await userEvent.click(screen.getByRole('radio', { name: t('objectLock.unitYears') }));
      const period = screen.getByRole('spinbutton', { name: t('objectLock.period') });
      await userEvent.clear(period);
      expect(screen.getByRole('button', { name: t('common.save') })).toBeDisabled();
      await userEvent.type(period, '2');
      await userEvent.click(screen.getByRole('button', { name: t('common.save') }));
      expect(props.onObjectLockSave).toHaveBeenCalledWith({ mode: 'COMPLIANCE', period: 2, unit: 'Years' });
    });

    it('re-seeds the form when the stored value changes', () => {
      const lockBucket = { ...PLAIN, objectLock: true };
      const base = setup({ tab: 'objectLock' }, lockBucket);
      expect(screen.getByRole('spinbutton', { name: t('objectLock.period') })).toHaveValue(30);
      cleanup();
      const { rerender } = render(
        <BrixProviders language="en">
          <BucketSettingsView {...base} tab="objectLock" bucket={lockBucket} />
        </BrixProviders>,
      );
      rerender(
        <BrixProviders language="en">
          <BucketSettingsView {...base} tab="objectLock" bucket={lockBucket} objectLock={{ mode: null, period: null, unit: 'Days' }} />
        </BrixProviders>,
      );
      expect(screen.getByRole('spinbutton', { name: t('objectLock.period') })).toHaveValue(null);
    });

    it('asks before removing the default', async () => {
      const props = setup({ tab: 'objectLock' }, { ...PLAIN, objectLock: true });
      await userEvent.click(screen.getByRole('button', { name: t('objectLock.removeDefault') }));
      const dialog = await screen.findByRole('alertdialog');
      expect(dialog).toHaveAccessibleName(t('objectLock.removeConfirm'));
      await userEvent.click(within(dialog).getByRole('button', { name: t('objectLock.removeConfirmLabel') }));
      expect(props.onObjectLockRemove).toHaveBeenCalled();
    });
  });
});
