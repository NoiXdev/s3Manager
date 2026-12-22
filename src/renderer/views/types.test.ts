import { describe, it, expectTypeOf } from 'vitest';
import type * as Types from './types';
import type * as SyncView from './sync/SyncView';
import type * as SettingsView from './settings/SettingsView';
import type * as DashboardView from './dashboard/DashboardView';
import type * as AccountDialogView from './accounts/AccountDialogView';
import type * as ImportAccountsDialogView from './accounts/ImportAccountsDialogView';

// Checked by `npm run typecheck`: the view-model types live in types.ts, the views re-export them.
describe('view-model types', () => {
  it('lives in types.ts and is re-exported by the views', () => {
    expectTypeOf<SyncView.SyncPlanVM>().toEqualTypeOf<Types.SyncPlanVM>();
    expectTypeOf<SyncView.SyncResultVM>().toEqualTypeOf<Types.SyncResultVM>();
    expectTypeOf<SyncView.SyncRunState>().toEqualTypeOf<Types.SyncRunState>();
    expectTypeOf<SyncView.SyncChange>().toEqualTypeOf<Types.SyncChange>();
    expectTypeOf<SyncView.SyncTab>().toEqualTypeOf<Types.SyncTab>();
    expectTypeOf<SyncView.SyncDirection>().toEqualTypeOf<Types.SyncDirection>();
    expectTypeOf<SettingsView.UpdateVM>().toEqualTypeOf<Types.UpdateVM>();
    expectTypeOf<SettingsView.LicenseVM>().toEqualTypeOf<Types.LicenseVM>();
    expectTypeOf<SettingsView.LinkExpiry>().toEqualTypeOf<Types.LinkExpiry>();
    expectTypeOf<SettingsView.LanguagePreference>().toEqualTypeOf<Types.LanguagePreference>();
    expectTypeOf<DashboardView.DashboardAccount>().toEqualTypeOf<Types.DashboardAccount>();
    expectTypeOf<AccountDialogView.AccountFormValue>().toEqualTypeOf<Types.AccountFormValue>();
    expectTypeOf<AccountDialogView.TestState>().toEqualTypeOf<Types.TestState>();
    expectTypeOf<ImportAccountsDialogView.DuplicateMode>().toEqualTypeOf<Types.DuplicateMode>();
    expectTypeOf<ImportAccountsDialogView.ImportPreviewRow>().toEqualTypeOf<Types.ImportPreviewRow>();
  });

  it('gives tasks optional file counts', () => {
    expectTypeOf<Types.TaskVM['filesDone']>().toEqualTypeOf<number | undefined>();
    expectTypeOf<Types.TaskVM['filesTotal']>().toEqualTypeOf<number | undefined>();
  });
});
