import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from '../../i18n';
import { BrixProviders } from '../../brix/BrixProviders';
import type { CorsRuleVM } from '../types';
import { CorsTab, type CorsDraft } from './CorsTab';

const t = (key: string): string => i18n.t(key);

const RULE: CorsRuleVM = { allowedOrigins: ['*'], allowedMethods: ['GET'], allowedHeaders: [], exposeHeaders: [], maxAgeSeconds: null };

/** Owns the draft the way the screen does, and reports every change. */
function Harness({ onRules }: { onRules(rules: CorsRuleVM[]): void }) {
  const [draft, setDraft] = useState<CorsDraft>({ rules: [RULE], mode: 'form', json: '[]', jsonError: null });
  return (
    <CorsTab
      cors={draft}
      onChange={(next) => {
        onRules(next.rules);
        setDraft({ ...next, jsonError: null });
      }}
      onSave={() => undefined}
      onClear={() => undefined}
    />
  );
}

function setup() {
  const onRules = vi.fn<(rules: CorsRuleVM[]) => void>();
  render(
    <BrixProviders language="en">
      <Harness onRules={onRules} />
    </BrixProviders>,
  );
  return { onRules, maxAge: screen.getByRole('textbox', { name: t('cors.rule.maxAge') }) as HTMLInputElement };
}

const lastAge = (onRules: ReturnType<typeof setup>['onRules']) => onRules.mock.lastCall![0][0].maxAgeSeconds;

describe('CorsTab max age', () => {
  it('keeps every typed digit: 1, 2, Backspace, 0 gives 10', async () => {
    const { onRules, maxAge } = setup();
    await userEvent.type(maxAge, '12{Backspace}0');
    expect(maxAge.value).toBe('10');
    expect(lastAge(onRules)).toBe(10);
  });

  it('shows an empty field and reports null after clearing', async () => {
    const { onRules, maxAge } = setup();
    await userEvent.type(maxAge, '30');
    await userEvent.clear(maxAge);
    expect(maxAge.value).toBe('');
    expect(lastAge(onRules)).toBeNull();
  });

  it('keeps a lone minus sign visible and reports null', async () => {
    const { onRules, maxAge } = setup();
    await userEvent.type(maxAge, '-');
    expect(maxAge.value).toBe('-');
    expect(lastAge(onRules)).toBeNull();
  });
});
