import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ConfirmDialog } from '@noix-dev/brix-react';
import fr from '@noix-dev/brix-core/catalogues/fr/confirm-dialog.json';
import de from '@noix-dev/brix-core/catalogues/de/confirm-dialog.json';
import deNav from '@noix-dev/brix-core/catalogues/de/nav.json';
import frSelect from '@noix-dev/brix-core/catalogues/fr/select.json';
import deTreeNav from '@noix-dev/brix-core/catalogues/de/tree-nav.json';
import frTaskList from '@noix-dev/brix-core/catalogues/fr/task-list.json';
import deSplitButton from '@noix-dev/brix-core/catalogues/de/split-button.json';
import frSplitButton from '@noix-dev/brix-core/catalogues/fr/split-button.json';
import frDropArea from '@noix-dev/brix-core/catalogues/fr/drop-area.json';
import frBreadcrumbs from '@noix-dev/brix-core/catalogues/fr/breadcrumbs.json';
import frEmptyState from '@noix-dev/brix-core/catalogues/fr/empty-state.json';
import frDataTable from '@noix-dev/brix-core/catalogues/fr/data-table.json';
import frRowActions from '@noix-dev/brix-core/catalogues/fr/row-actions.json';
import frTable from '@noix-dev/brix-core/catalogues/fr/table.json';
import deDescriptionList from '@noix-dev/brix-core/catalogues/de/description-list.json';
import frCopy from '@noix-dev/brix-core/catalogues/fr/copy.json';
import frRepeatableRows from '@noix-dev/brix-core/catalogues/fr/repeatable-rows.json';
import deDateTimePicker from '@noix-dev/brix-core/catalogues/de/date-time-picker.json';
import deDatePicker from '@noix-dev/brix-core/catalogues/de/date-picker.json';
import frFormField from '@noix-dev/brix-core/catalogues/fr/form-field.json';
import deCodeEditor from '@noix-dev/brix-core/catalogues/de/code-editor.json';
import frTagInput from '@noix-dev/brix-core/catalogues/fr/tag-input.json';
import frChip from '@noix-dev/brix-core/catalogues/fr/chip.json';
import deCallout from '@noix-dev/brix-core/catalogues/de/callout.json';
import deStatTile from '@noix-dev/brix-core/catalogues/de/stat-tile.json';
import frStatTile from '@noix-dev/brix-core/catalogues/fr/stat-tile.json';
import plStatTile from '@noix-dev/brix-core/catalogues/pl/stat-tile.json';
import deSearchField from '@noix-dev/brix-core/catalogues/de/search-field.json';
import frSearchField from '@noix-dev/brix-core/catalogues/fr/search-field.json';
import plSearchField from '@noix-dev/brix-core/catalogues/pl/search-field.json';
import frAppearancePicker from '@noix-dev/brix-core/catalogues/fr/appearance-picker.json';
import dePB from '@noix-dev/brix-core/catalogues/de/progress-bar.json';
import deTextarea from '@noix-dev/brix-core/catalogues/de/textarea.json';
import plConfirmDialog from '@noix-dev/brix-core/catalogues/pl/confirm-dialog.json';
import plNav from '@noix-dev/brix-core/catalogues/pl/nav.json';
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

  it('shows Polish labels for language "pl"', () => {
    renderDialog('pl');
    expect(screen.getByRole('button', { name: plConfirmDialog.cancel })).toBeInTheDocument();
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
  it('includes the files families (data-table, row-actions, table, drop-area, breadcrumbs, empty-state, split-button)', () => {
    expect(brixLabels('de')).toMatchObject(deSplitButton);
    expect(brixLabels('fr')).toMatchObject({
      ...frDataTable,
      ...frRowActions,
      ...frTable,
      ...frDropArea,
      ...frBreadcrumbs,
      ...frEmptyState,
      ...frSplitButton,
    });
  });
  it('includes the detail families (description-list + copy, repeatable-rows, date-time-picker + date-picker, form-field)', () => {
    expect(brixLabels('de')).toMatchObject({ ...deDescriptionList, ...deDateTimePicker, ...deDatePicker });
    expect(brixLabels('fr')).toMatchObject({ ...frCopy, ...frRepeatableRows, ...frFormField });
  });
  it('includes the bucket settings families (code-editor, tag-input + chip, callout)', () => {
    expect(brixLabels('de')).toMatchObject({ ...deCodeEditor, ...deCallout });
    expect(brixLabels('fr')).toMatchObject({ ...frTagInput, ...frChip });
  });
  it('includes the accounts and dashboard families (stat-tile, textarea; dialog, callout and empty-state are covered above)', () => {
    expect(brixLabels('de')).toMatchObject({ ...deStatTile, ...deTextarea });
    expect(brixLabels('fr')).toMatchObject(frStatTile);
    expect(brixLabels('pl')).toMatchObject(plStatTile);
  });
  it('includes the settings families (search-field, appearance-picker, progress-bar, select, form-field)', () => {
    expect(brixLabels('de')).toMatchObject({ ...deSearchField, ...dePB });
    expect(brixLabels('fr')).toMatchObject({ ...frSearchField, ...frAppearancePicker });
    expect(brixLabels('pl')).toMatchObject(plSearchField);
  });
  it('returns the Polish slices for pl', () => {
    expect(brixLabels('pl')).toMatchObject({ ...plConfirmDialog, ...plNav });
  });
  it('falls back to English (empty slice) for nl and ro, which have no Brix catalogues yet', () => {
    expect(brixLabels('nl')).toEqual({});
    expect(brixLabels('ro')).toEqual({});
  });
});
