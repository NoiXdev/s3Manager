import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ConfirmDialog } from '@noix-dev/brix-react';
import fr from '@noix-dev/brix-core/catalogues/fr/confirm-dialog.json';
import de from '@noix-dev/brix-core/catalogues/de/confirm-dialog.json';
import deNav from '@noix-dev/brix-core/catalogues/de/nav.json';
import frSelect from '@noix-dev/brix-core/catalogues/fr/select.json';
import deTreeNav from '@noix-dev/brix-core/catalogues/de/tree-nav.json';
import frTaskList from '@noix-dev/brix-core/catalogues/fr/task-list.json';
import { BrixProviders } from './BrixProviders';
import { brixLabels } from './labels';

function renderDialog(language: string) {
  render(
    <BrixProviders language={language}>
      <ConfirmDialog open title="Q" onOpenChange={() => undefined} />
    </BrixProviders>,
  );
}

describe('BrixProviders', () => {
  it('shows French labels for language "fr"', () => {
    renderDialog('fr');
    expect(screen.getByRole('button', { name: fr.cancel })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: fr.confirm })).toBeInTheDocument();
  });

  it('shows German labels for language "de"', () => {
    renderDialog('de');
    expect(screen.getByRole('button', { name: de.cancel })).toBeInTheDocument();
  });

  it('keeps English defaults for "en"', () => {
    renderDialog('en');
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('maps regional tags such as "fr-CH" to the base language', () => {
    renderDialog('fr-CH');
    expect(screen.getByRole('button', { name: fr.cancel })).toBeInTheDocument();
  });
});

describe('brixLabels', () => {
  it('returns an empty object for English', () => {
    expect(brixLabels('en')).toEqual({});
  });
  it('merges family slices for de and fr', () => {
    expect(brixLabels('fr')).toMatchObject(fr);
    expect(brixLabels('de')).toMatchObject(de);
  });
  it('includes the shell families (nav, select, tree-nav, task-list)', () => {
    expect(brixLabels('de')).toMatchObject({ ...deNav, ...deTreeNav });
    expect(brixLabels('fr')).toMatchObject({ ...frSelect, ...frTaskList });
  });
});
