import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from './i18n';
import { AppProviders } from './AppProviders';

vi.mock('./brix/BrixProviders', () => ({
  BrixProviders: ({ language, children }: { language: string; children: ReactNode }) => (
    <div data-testid="brix" data-lang={language}>{children}</div>
  ),
}));

const withQuery = (ui: ReactNode) => <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>;

beforeEach(() => {
  (window as unknown as { s3: unknown }).s3 = {
    onUploadProgress: vi.fn(() => () => {}),
    onDownloadProgress: vi.fn(() => () => {}),
    onSyncProgress: vi.fn(() => () => {}),
  };
});

describe('AppProviders', () => {
  it('passes the current i18n language to Brix and follows changes', async () => {
    await act(async () => { await i18n.changeLanguage('en'); });
    render(withQuery(<AppProviders><span>child</span></AppProviders>));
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
