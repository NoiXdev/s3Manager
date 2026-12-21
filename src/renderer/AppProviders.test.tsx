import type { ReactNode } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import i18n from './i18n';
import { AppProviders } from './AppProviders';

vi.mock('./brix/BrixProviders', () => ({
  BrixProviders: ({ language, children }: { language: string; children: ReactNode }) => (
    <div data-testid="brix" data-lang={language}>{children}</div>
  ),
}));

describe('AppProviders', () => {
  it('passes the current i18n language to Brix and follows changes', async () => {
    await act(async () => { await i18n.changeLanguage('en'); });
    render(<AppProviders><span>child</span></AppProviders>);
    expect(screen.getByTestId('brix')).toHaveAttribute('data-lang', 'en');
    expect(screen.getByText('child')).toBeInTheDocument();
    try {
      await act(async () => { await i18n.changeLanguage('de'); });
      expect(screen.getByTestId('brix')).toHaveAttribute('data-lang', 'de');
    } finally {
      await act(async () => { await i18n.changeLanguage('en'); });
    }
  });
});
