import { describe, it, expect } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import i18n from './i18n';
import { AppProviders } from './AppProviders';

function Probe() {
  return <span data-testid="probe">child</span>;
}

describe('AppProviders', () => {
  it('renders children and survives a language change', async () => {
    render(<AppProviders><Probe /></AppProviders>);
    expect(screen.getByTestId('probe')).toBeInTheDocument();
    await act(async () => { await i18n.changeLanguage('de'); });
    expect(screen.getByTestId('probe')).toBeInTheDocument();
    await act(async () => { await i18n.changeLanguage('en'); });
  });
});
