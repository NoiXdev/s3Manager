# Brix GUI Phase 2 — Close-out

Phase 2 (plan: `docs/plans/2026-12-21-brix-gui-phase-2.md`) is implemented on `feat/brix-gui`: every screen is wired through `src/renderer/screens/**`, the old `src/renderer/components/**` layer is gone, and F5 refresh from PR #84 is rebuilt. Each task passed a spec + quality review; a final whole-branch review and one fix wave followed.

## Merge gates (maintainer)

- Real-app smoke run (`npm start`): account → bucket → scroll a large prefix → sort by size; upload a file and a **folder with many files** (queue of 4, grouped tray); cancel a download (no `.part` left); object detail, all five tabs; bucket settings (CORS form ↔ JSON, versioning, Object Lock); sync preview + small run, leave and return; **F5 reloads the listing, not the window**; language `de`, dark mode; edit an account with an empty secret.
- Native-speaker pass over pl/nl/ro: `docs/plans/2026-12-21-brix-gui-translation-review.md`.

## Follow-ups

- Bulk download retry: retry only the failed items with the original conflict policy (today a retry re-runs every item, so under `keepBoth` already-downloaded files get a second copy). An attempt with `conflict: 'skip'` was reverted (0d24620) because it never re-fetched failed files that already had a local copy.
- Brix upstream: `TabItem` has no per-item `disabled` (Sync tabs during a run are refused, not shown disabled). NoiXdev/noix-brix#159, #160 still open.

## Rulings made during execution

Each line: decision — reason — cost if wrong.

## Rulings
- R-P1: add `src/renderer/AppProviders.tsx` (BrixProviders with i18n language + TasksProvider from T2 on) used by `main.tsx` and by screen/App tests — App.test has no main.tsx, so the providers must be importable — cost if wrong: one wrapper file.
- R-P2: T5 does NOT delete `hooks/useObjectActions.ts`, `components/transfer/NameDialog.tsx`, `MoveDialog.tsx`, `FolderPicker.tsx`; T6 deletes them with `MetadataPanel` — plan order defect, spec unaffected — cost: none.
- R-P3: `components/accounts/ProviderBadge.tsx` is deleted in T10, not T9 — same reason — cost: none.
- R-P4: T3 keeps `SyncRunProvider` mounted in App until T8; sync progress is not visible outside Sync between T3 and T8 (branch only) — cost: none, T8 restores it in the tray.
- keysGone also drops selected keys under a gone folder key (reviewer Minor 2) — T5 deletes/moves folders and relies on it (Review Focus 2) — cost: none. Sent into fix round 1.
- bulk download with failed items → task state `failed` (error = count of failed files), no success toast (reviewer Minor 4) — tray must not show a partial failure as done — cost: none. Into fix round 1.
- Review Focus 1 test must change the UI-side account/bucket between start and finish (reviewer Minor 1) — the plan requires that line pinned — cost: none. Into fix round 1.
- R-T3a: Task 3 adds `src/renderer/screens/accounts/toAccountVM.ts` (`toAccountVM(account: Account): AccountVM`, ProviderId 'amazon-s3'→'aws') shared by shell, accounts, dashboard, sync — avoids four copies — cost: one file.
- R-T3b: CreateBucketDialogView gets no `regionDefault` (createBucket channel has no region arg; buckets go to the account's region) — non-goal: no IPC changes — cost: none.
- restore the success toast `buckets.created` after creating a bucket (reviewer Minor) — spec: all current features kept — cost: none. Into fix round 1.
- tree levels are refetched when an account is selected again (invalidate `['tree', accountId]` on account change, or a finite staleTime) (reviewer Minor) — stale folders after switching back mislead — cost: one refetch. Into fix round 1.
- R-T4a: components/files/Breadcrumb.tsx is deleted in T6 with transfer/FolderPicker+MoveDialog (MetadataPanel chain, see R-P2) — cost: none.
- carried into T5 — lastModified sort keeps undated entries last in both directions (old sortEntries pinned it) + a lastModified test; sort resets on bucket change (not on prefix change) — anti-goal: pinned behaviour not dropped; avoid surprise full loads — cost: small.
- the overwrite finding enters the loop — pre-existing (old UI had no guard either) but a data-loss risk fixable in the renderer without IPC changes: object target → headObject must be NotFound; folder target → listObjects(prefix=dest) first page must be empty; otherwise refuse that item with "already exists" (counts as failed) — cost: one request per moved item.
- CORS ID loss (plan-adjacent — plan's CorsRuleVM had no id) is fixed, not accepted — spec requires all current features kept; old editor round-tripped IDs — cost if wrong: one optional field on CorsRuleVM + corsJson read/write of ID.
- a save that succeeds after its dialog closed shows a success toast but does not navigate (no onSaved) — the account exists so the user must learn it; yanking the selection after cancel is the misleading part — cost if wrong: user selects the new account manually.
- dashboard bucket total keeps summing per account (plan said "distinct bucket count") — same name on two accounts/endpoints are different buckets; matches old behaviour — cost if wrong: one-line change to a Set.
- the real-app smoke run (Step 4) is not done by the subagent — it can't drive Electron and it would touch the maintainer's real S3 accounts; the controller does a read-only pass and hands write actions (upload, cancel download) to the maintainer — cost if wrong: smoke coverage depends on the maintainer. The licence list is regenerated as a separate chore commit.
- the final fix wave also takes these minors — cached NotFound closing a reopened panel; double-submit guards on detail mutations (restore/metadata save create versions); bulk download retry uses conflict 'skip' (amends the Task 2 partial-failure ruling); requests-map cleanup for finished tasks; tree refresh after folder upload; 4 unused i18n keys + dead lib/keys.parentPrefix; App.tsx indentation — all cheap and in the touched files — cost if wrong: a slightly larger fix diff.
- the smoke run and native-speaker pass are merge gates for the maintainer, not part of Task 11's completion — the reviewer is right that nobody ran the app — cost if wrong: none, it only blocks merge until done.
- reverted 5290894 (commit 0d24620) instead of a second fix wave — restores the original-policy retry (correct under overwrite/skip, duplicates done files under keepBoth); the proper fix (retry only the failed items with the original policy) is a follow-up — cost if wrong: keepBoth retry duplicates already-downloaded files until the follow-up lands.

## Deferred minor findings

Minor review findings that were not fixed, per task. The final review triaged them: none blocks the merge beyond the gates above.

- Task 1: useAppearance.setMode — failed save is silent and `mode` lags until the save resolves (revisit in T10 settings wiring)
- Task 1: no test pins useAppearance + applyMode('system') OS tracking (old useTheme test covered it)
- Task 1: no separate RED run recorded (process)
- Task 1: no explicit identity test for a selection-only keysGone no-op
- Task 2: requests map keeps closures of done tasks until remove/clearFinished
- Task 2: missing tests — failed-items toast text, skipped vs conflicts, no toast on cancel, retry after cancel, StrictMode double subscribe
- Task 2: rejected IPC errors read "Error: <message>"
- Task 2: de/fr/pl/nl/ro strings machine-written → Task 11 translation review list
- Task 2: RF1 test changes state in a child Probe, not in a re-rendered provider (weak simulation)
- Task 3: refetch error of a loaded tree level not shown (data wins over isError)
- Task 3: account-select search/empty/disabled coverage gone (depends on Brix select)
- Task 3: App.tsx treeRowActions uses i18n.t instead of useTranslation
- Task 3: ResizeObserver/Element stubs local to App.test — move to vitest.setup when a second test needs them
- Task 3: loadChildren retry branch reads closed-over keys
- Task 4: no-retry test asserts too early; no screen-level tests for sort header/aria-sort, error state, empty folder; possible double fetchNextPage in one tick (harmless); unused keys files.loadMore, files.dropToUpload (T11 key cleanup)
- Task 4: natural/case-insensitive name order gone — by spec (server order); note for the user guide
- Task 5: no upload-folder test with real DroppedFile.path; non-default upload-link expiry untested; move where every key is filtered out closes silently; move dialog always shows expander; folder upload does not refresh tree; accountId!/bucket! assertions in useFileOps
- Task 5: overwrite check is not atomic (check-then-move); folder check is first page only
- Task 5b: no RED/GREEN pasted; refreshKeys tests compare literals (no drift check vs hooks); dialog guard matches any role=dialog (popovers?); dialog case not asserting no preventDefault; no App-level F5 test; manual check F5 does not reload the Electron window (Task 11 smoke run)
- Task 6: copy URL falls back to 3600s before settings load; `gone` from cached NotFound may close a reopened panel early; stable-ref tests only rerender (no real refetch); retention min is day-level (same-day earlier time passes view, S3 rejects); tab wrap / size column not checked visually in de/fr (controller checks in mock)
- Task 6: failed refetch with existing data shows no error (by design); TabGate↔ObjectDetailView type-only import cycle; fr: current version row shows only the "actuelle" badge, id fully truncated (controller visual check, de/fr tabs wrap fine, size column visible)
- Task 7: no test for save-on-A-after-switch-to-B or form→JSON→form with edits; save toasts don't name bucket; background refetch replaces unsaved CORS edits (pre-existing); max-age local text keyed by index survives rule removal; ObjectLockTab no double-submit guard (pre-existing); unused cors.* keys (Task 11)
- Task 7: fix-round tests written after code (no RED; re-review judged they would fail without fix); confirm-while-busy guard untested
- Task 8: sync tab not marked blocked (no aria-disabled — Brix gap); tab-guard test never run without guard; live() removed-account fallback keeps a stale plan; refused runSync returns null like a failure; unused sync.* keys (Task 11); lastSyncResult shown without saying which run
- Task 8: removed-account clearOutputs effect has no dedicated test
- Task 9: late-export test may pass without its guard (remount); import success toast after close (acceptable); import duplicate choice can go stale if list refetches after preview; edit dialog silently abandoned on navigation (saved anyway)
- Task 9: Save looks enabled while a prior save is in flight (silent refusal); stale-session reset() may detach a newer observer (no effect)
- Task 10: presignExpirySeconds unchecked cast to LinkExpiry (pre-existing); dashboard lost per-provider breakdown (approved view design); show/hide licences toggle dropped (view design)
- Task 10: no test pins "A fails after B succeeded keeps B" (code self-heals via refetch); two quick successful theme changes show two saved toasts
- Task 11: review-doc intro wording ("after the unused-key cleanup"); unused hook/lib claim not exhaustively verified
- Final fix wave: per-kind double-submit guard drops a second, different version action silently and is not keyed by object; drag.ts .catch also catches onFiles exceptions (misreports as unreadable); onTreeChanged unscoped (refreshes current bucket's tree after a switch); finished tasks of a large folder upload stay in the array until cleared; split tasks context (re-render on every progress tick); standardise error-toast titles on fromError; name-helper duplicates; Retention tab while Object Lock loads/fails; account edit/import doesn't invalidate buckets/objects/tree caches; tree stale after sync / emptied folder; current folder can vanish under the user; Back from bucket settings loses the folder; failed head refetch hides loaded data (rule mismatch with tabStateOf)
