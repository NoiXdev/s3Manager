# Brix GUI — Phase 1 (foundation, mocks, transfer backend) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put Brix 1.5 into the renderer, build every redesigned screen as a presentational view shown with static data in a clickable mock app, and add the transfer capabilities (download progress, cancel, bulk download, sync cancel by run id) the new UI needs.

**Architecture:** New screens are written as presentational *views* (`src/renderer/views/**`): props in, callbacks out, no hooks that call `window.s3`. A separate Vite entry (`mocks/`) renders the views with fixture data so the maintainer can click through them. Phase 2 (separate plan, written after mock sign-off) wires the existing data hooks to these views and deletes the old components. Backend additions are independent of the views and land in `src/main` with unit tests.

**Tech Stack:** React 19, Tailwind 4, Vite 8, Electron 45 / Forge, `@noix-dev/brix-react` 1.5.0, vitest 5 + Testing Library, `aws-sdk-client-mock`.

**Spec:** `docs/specs/2026-12-20-brix-gui-design.md`

## Global Constraints

- Branch `feat/brix-gui`, created from `chore/deps-update` once that is committed; per-task commits with Conventional Commits; nothing merges into `main` in this phase.
- `@noix-dev/brix-react`, `@noix-dev/brix-core`, `@noix-dev/brix-tokens` pinned to `1.5.0`; TypeScript `~6.0.3` (Brix peer admits 5–7; typescript-eslint caps at `<6.1`).
- The three Brix CSS lines live together in `src/renderer/index.css`; theme `noix` (`data-brix-theme="noix"` on `<html>`).
- Views use Brix components and tokens only — no `slate-*` / `dark:` utilities, no restyling of Brix internals. Composition of Brix primitives is fine.
- All user-visible strings in views come from i18n keys in all six app locales (en, de, fr, pl, nl, ro) — views take `t` results via `useTranslation`, which is allowed in views (it does not touch `window.s3`).
- Brix labels: `UiLabelsProvider` fed with the per-family catalogue slices from `@noix-dev/brix-core/catalogues/{de,fr,pl}/<family>.json` for the families the views draw (plus the families they draw, per the table in Brix `docs/usage.md`); English needs no slices.
- Optional Brix peers installed only for what is used: CodeMirror set + `@codemirror/lang-json` (CORS JSON), `react-aria`, `react-stately`, `@internationalized/date` (retention date).
- Code, comments, commits in English.

## Review Focus

1. **Object keys with spaces, unicode and `+`** in the file list, breadcrumbs, drag payloads and bulk download paths — must display and round-trip unchanged (Task 6, Task 12).
2. **Cancelling a download mid-stream** — the partial file must be gone and the task must end as cancelled, not failed (Task 11).
3. **Bulk download of a folder whose keys contain `../` or a leading `/`** — files must never be written outside the chosen directory (Task 12).
4. **A second sync started while one runs, then cancel of the first run id** — must not cancel the second (Task 13).
5. **Switching language to French** — Brix components show French labels, not English fallbacks, for the families the views use (Task 1).

---

## File Structure

```
src/renderer/index.css                       # Brix CSS lines (modified)
index.html                                   # data-brix-theme + boot script (modified)
src/renderer/appearance.ts                   # applyMode/bootMode wrapping brix-core applyTheme/initTheme
src/renderer/brix/BrixProviders.tsx          # UiLabelsProvider + UiLanguageProvider + ToastHost
src/renderer/brix/labels.ts                  # language → merged Brix catalogue slices
src/renderer/views/types.ts                  # view-model types shared by views, mocks and phase 2
src/renderer/views/shell/AppShellView.tsx
src/renderer/views/files/FilesView.tsx
src/renderer/views/files/ObjectDetailView.tsx
src/renderer/views/bucket/BucketSettingsView.tsx
src/renderer/views/sync/SyncView.tsx
src/renderer/views/accounts/AccountsView.tsx
src/renderer/views/accounts/AccountDialogView.tsx
src/renderer/views/dashboard/DashboardView.tsx
src/renderer/views/settings/SettingsView.tsx
mocks/index.html, mocks/main.tsx, mocks/MockApp.tsx, mocks/fixtures.ts
vite.mocks.config.mts
src/main/transfers/registry.ts               # task id → AbortController
src/main/s3/objects.ts                       # downloadObject progress/abort, uploadObject abort (modified)
src/main/s3/bulkDownload.ts                  # expand selection, safe paths, aggregate progress
src/main/ipc/channels.ts, src/main/ipc/register.ts, src/preload.ts  (modified)
```

---

### Task 1: Brix foundation (install, stylesheet, appearance, labels)

**Files:**
- Modify: `package.json`, `src/renderer/index.css`, `index.html`, `src/renderer/main.tsx`, `src/renderer/hooks/useTheme.ts`
- Create: `src/renderer/appearance.ts`, `src/renderer/brix/BrixProviders.tsx`, `src/renderer/brix/labels.ts`
- Test: `src/renderer/appearance.test.ts`, `src/renderer/brix/BrixProviders.test.tsx`, `src/renderer/hooks/useTheme.test.tsx` (adapt)

**Interfaces:**
- Produces: `brixLabels(language)`; `APPEARANCE_KEY = 's3manager.appearance'`; `applyMode(mode: 'system' | 'light' | 'dark'): void`; `bootMode(): void`; `<BrixProviders language={string}>{children}</BrixProviders>`.

- [ ] **Step 1:** `git switch -c feat/brix-gui`; `npm i -E @noix-dev/brix-react@1.5.0 @noix-dev/brix-core@1.5.0 @noix-dev/brix-tokens@1.5.0`. Verify `npm ls typescript` shows 6.0.x and no ERESOLVE.
- [ ] **Step 2: Failing tests.** `appearance.test.ts`: `applyMode('dark')` → `document.documentElement.classList.contains('dark') === true` and `localStorage.getItem(APPEARANCE_KEY + ...)` per brix-core's key format holds `'dark'`; `applyMode('light')` removes `dark`; `bootMode()` with a stored `'dark'` adds `dark` before any React render. `BrixProviders.test.tsx`: rendering a Brix `ConfirmDialog` (open) inside `<BrixProviders language="fr">` shows the cancel label from `@noix-dev/brix-core/catalogues/fr/confirm-dialog.json`; with `language="de"` the German one; `brixLabels("en")` returns `{}`.
- [ ] **Step 3:** Run `npx vitest run src/renderer/appearance.test.ts src/renderer/brix` → FAIL (modules missing).
- [ ] **Step 4: Implement.** `index.css`: replace content with the three Brix imports (`@noix-dev/brix-tokens`, `@noix-dev/brix-tokens/themes/noix.css`, `@noix-dev/brix-react/styles.css`), keep the `#root` height rules; drop the custom `dark` variant only if Brix's tokens define it (check `brix-tokens` — keep otherwise). `index.html`: `<html data-brix-theme="noix">`. `appearance.ts` wraps `applyTheme`/`initTheme` from `@noix-dev/brix-core`. `main.tsx` calls `bootMode()` before `createRoot`. `useTheme(theme)` keeps its signature and calls `applyMode`. `BrixProviders` composes `UiLanguageProvider`, `UiLabelsProvider` (labels from `brixLabels(language)`) and the toast host; `labels.ts` exports `brixLabels(language: "en" | "de" | "fr"): Partial<UiLabels>` merging the slices of the families the views use (dialog, confirm-dialog, data-table, breadcrumbs, tree-nav, drop-area, progress-bar, task-list, toast, appearance-picker, tabs, combobox, copy, empty-state, pagination) and the families those draw.
- [ ] **Step 5:** `npm run typecheck && npm test` → all pass (old screens still render; their look may change, that is expected on this branch).
- [ ] **Step 6:** Commit `feat(ui): add Brix foundation with noix theme and appearance boot`.

### Task 2: View-model types and mock harness

**Files:**
- Create: `src/renderer/views/types.ts`, `mocks/index.html`, `mocks/main.tsx`, `mocks/MockApp.tsx`, `mocks/fixtures.ts`, `vite.mocks.config.mts`
- Modify: `package.json` (script `"mocks": "vite --config vite.mocks.config.mts"`), `tsconfig.json` (include `mocks`), `eslint.config.mjs` if it scopes files
- Test: `mocks/fixtures.test.ts`

**Interfaces:**
- Produces (in `views/types.ts`):
  - `AccountVM { id: string; label: string; provider: 'aws' | 'hetzner' | 'custom'; endpoint?: string; region: string }`
  - `BucketVM { name: string; objectLock: boolean; versioning: 'unversioned' | 'enabled' | 'suspended' }`
  - `EntryVM { key: string; name: string; kind: 'folder' | 'object'; size: number | null; lastModified: string | null; storageClass?: string }`
  - `TaskVM { id: string; kind: 'upload' | 'download' | 'sync'; label: string; state: 'queued' | 'running' | 'done' | 'failed' | 'cancelled'; loaded: number; total: number | null; error?: string }`
  - `Section = 'dashboard' | 'files' | 'bucketSettings' | 'sync' | 'accounts' | 'settings'`
- Produces (in `mocks/fixtures.ts`): `accounts: AccountVM[]` (3, one per provider), `buckets: Record<string, BucketVM[]>`, `entries(prefix: string): EntryVM[]` (deterministic, includes 5,000 objects under `logs/` for windowing, and keys `"Quartalsbericht Q3 (final).pdf"`, `"über/ä+b.txt"`), `tasks: TaskVM[]` (one per state).

- [ ] **Step 1: Failing test** `fixtures.test.ts`: `entries('logs/').length === 5000`; `entries('')` contains a folder `über/` and the object `Quartalsbericht Q3 (final).pdf`; every `EntryVM.key` starts with the prefix asked for.
- [ ] **Step 2:** Run `npx vitest run mocks` → FAIL.
- [ ] **Step 3:** Implement types, fixtures, harness: `vite.mocks.config.mts` uses `@vitejs/plugin-react` + `@tailwindcss/vite`, root `mocks/`, port 5190, imports `src/renderer/index.css`. `MockApp` keeps `section`, account, bucket, prefix, selection in `useState` and renders the views from Tasks 3–9 (start with a placeholder per section; each later task replaces its placeholder). A floating dev bar switches mode (light/dark), language (en/de/fr) and an "empty / loading / error" state toggle passed to the views.
- [ ] **Step 4:** `npx vitest run mocks` → PASS; `npm run mocks` serves on 5190 without console errors.
- [ ] **Step 5:** Commit `feat(mocks): add view-model types and mock harness`.

### Task 3: Shell view

**Files:** Create `src/renderer/views/shell/AppShellView.tsx`; Test `AppShellView.test.tsx`; Modify `mocks/MockApp.tsx`, i18n locales.

**Interfaces:**
- Produces: `AppShellView(props: { accounts: AccountVM[]; accountId: string | null; onAccountChange(id: string): void; tree: TreeNavRow[]; currentTreeKey?: string; onTreeSelect(key: string): void; onTreeLoadChildren(key: string): void; onTreeDrop(key: string, event: DragEvent): void; section: Section; onSectionChange(s: Section): void; tasks: TaskVM[]; taskHandlers: { onCancel(id): void; onRetry(id): void; onRemove(id): void; onClearFinished(): void }; children: ReactNode })`. Tree keys: `bucket` for buckets, `bucket/prefix/` for folders.

- [ ] **Step 1: Failing tests:** renders nav items Dashboard, Files, Sync, Accounts, Settings (no CORS/Object Lock/Versioning items); clicking "Sync" calls `onSectionChange('sync')`; opening a bucket row calls `onTreeLoadChildren('media')`; with one running task the `TaskTray` shows its label.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement with `FrameSidebar`, `Combobox`/`Select` for the account, `TreeNav`, `NavSection`/`NavItem`, `TaskTray` + `TaskList` (map `TaskVM` → `TaskItem`). **Step 4:** Run → PASS; wire into `MockApp`.
- [ ] **Step 5:** Commit `feat(ui): add shell view with bucket tree and task tray`.

### Task 4: Files view

**Files:** Create `src/renderer/views/files/FilesView.tsx`; Test `FilesView.test.tsx`; Modify `mocks/MockApp.tsx`, locales.

**Interfaces:**
- Produces: `FilesView(props: { bucket: string | null; prefix: string; entries: EntryVM[]; state: 'ready' | 'loading' | 'empty' | 'error'; hasMore: boolean; loadingMore: boolean; onEndReached(): void; sort: TableSort; onSortChange(s: TableSort): void; selectedKeys: string[]; onSelectedKeysChange(k: string[]): void; onOpen(entry: EntryVM): void; onNavigate(prefix: string): void; onDropFiles(files: DroppedFile[], targetPrefix: string): void; onMove(keys: string[], targetPrefix: string): void; onAction(action: 'upload' | 'uploadFolder' | 'newFolder' | 'uploadLink' | 'refresh' | 'bucketSettings' | 'download' | 'delete' | 'rename' | 'move', keys: string[]): void; detail?: ReactNode })`, where `DroppedFile` is Brix DropArea's file-with-relative-path type.

- [ ] **Step 1: Failing tests:** breadcrumbs show `bucket / logs / 2026` for prefix `logs/2026/` and clicking `logs` calls `onNavigate('logs/')`; with 5,000 entries fewer than 200 `<tr>` are in the DOM (windowed); selecting two rows shows a selection bar with Download / Move / Delete and "Download" calls `onAction('download', [k1, k2])`; activating a folder row calls `onNavigate`; `F5` calls `onAction('refresh', [])`; the key `"Quartalsbericht Q3 (final).pdf"` renders verbatim; `state='empty'` renders an `EmptyState` with an upload action.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement: `FrameListDetail` (list = table, detail = `props.detail`), `PageHeader` + `Breadcrumbs` (crumbs droppable → `onMove`), toolbar `Button`s + `SplitButton` (Upload file / folder), `DataTable` with `virtual`, `onEndReached`, `selectedKeys`, `rowActions`, drag rows, folder rows droppable, `DropArea` with `folders` around the table. **Step 4:** Run → PASS; wire into `MockApp` with fixture entries and a fake 300 ms `onEndReached`.
- [ ] **Step 5:** Commit `feat(ui): add files view with windowed table and drop area`.

### Task 5: Object detail view

**Files:** Create `src/renderer/views/files/ObjectDetailView.tsx`; Test `ObjectDetailView.test.tsx`; Modify `mocks/MockApp.tsx`, locales.

**Interfaces:**
- Produces: `ObjectDetailView(props: { object: EntryVM & { etag: string; contentType: string; public: boolean | null }; tab: 'details' | 'versions' | 'permissions' | 'metadata' | 'retention'; onTabChange(t): void; versions: { id: string; lastModified: string; size: number; latest: boolean; deleteMarker: boolean }[]; grants: { grantee: string; type: 'group' | 'email' | 'canonical'; permission: string }[]; metadata: { contentType: string; cacheControl: string; contentDisposition: string; custom: { key: string; value: string }[] }; retention: { mode: 'GOVERNANCE' | 'COMPLIANCE' | null; until: string | null; legalHold: boolean | null }; objectLockEnabled: boolean; on: { download(): void; copyUrl(): void; togglePublic(): void; restoreVersion(id): void; deleteVersion(id): void; saveGrants(g): void; saveMetadata(m): void; applyRetention(r): void; toggleLegalHold(): void; close(): void } })`.

- [ ] **Step 1: Failing tests:** five tabs present, Retention tab disabled when `objectLockEnabled` false; Details shows key, size, content type, ETag via `DescriptionList` and a `CopyButton` for the key; Metadata tab: adding a duplicate custom key shows the duplicate error from `files.metadataDialog.duplicateKey` and blocks save; deleting a version goes through `ConfirmDialog` with `versioning.deleteConfirm`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement with `Tabs`, `DescriptionList`, `CopyButton`, `DataTable` (versions, grants), `RepeatableRows` (metadata), `DateTimePicker` + `SegmentedChoice` (retention), `ConfirmDialog`. **Step 4:** Run → PASS; show in the files mock's detail slot when one object is selected.
- [ ] **Step 5:** Commit `feat(ui): add object detail view with tabs`.

### Task 6: Bucket settings view

**Files:** Create `src/renderer/views/bucket/BucketSettingsView.tsx`; Test `BucketSettingsView.test.tsx`; Modify `package.json` (CodeMirror peers + `@codemirror/lang-json`), `mocks/MockApp.tsx`, locales.

**Interfaces:**
- Produces: `BucketSettingsView(props: { bucket: BucketVM; tab: 'cors' | 'versioning' | 'objectLock'; onTabChange(t): void; cors: { rules: CorsRuleVM[]; mode: 'form' | 'json'; json: string; jsonError: string | null }; onCorsChange(...): void; onCorsSave(): void; onCorsClear(): void; onVersioningChange(next: 'enabled' | 'suspended'): void; objectLock: { mode: 'GOVERNANCE' | 'COMPLIANCE' | null; period: number | null; unit: 'Days' | 'Years' }; onObjectLockSave(v): void; onObjectLockRemove(): void })`, `CorsRuleVM = { allowedOrigins: string[]; allowedMethods: string[]; allowedHeaders: string[]; exposeHeaders: string[]; maxAgeSeconds: number | null }`.

- [ ] **Step 1: Failing tests:** switching CORS to JSON shows a `CodeEditor` labelled `cors.jsonAria`; invalid JSON shows `jsonError` and disables Save; "Clear all" requires confirmation (`cors.clearConfirm`); Object Lock tab on a bucket without Object Lock shows `objectLock.notEnabled` in a `Callout` and no form; suspend versioning asks `versioning.suspendConfirm`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement with `PageHeader`, `Tabs`, `Card`s per CORS rule with `TagInput` for lists, `CodeEditor` (json extension), `Switch`/`SegmentedChoice`, `Callout`, `ConfirmDialog`. **Step 4:** Run → PASS; reachable in mocks from the files header action and the tree row menu.
- [ ] **Step 5:** Commit `feat(ui): add bucket settings view`.

### Task 7: Sync view

**Files:** Create `src/renderer/views/sync/SyncView.tsx`; Test `SyncView.test.tsx`; Modify `mocks/MockApp.tsx`, locales.

**Interfaces:**
- Produces: `SyncView(props: { tab: 'bucket' | 'local'; onTabChange(t): void; source: EndpointVM; dest: EndpointVM; local: { dir: string | null; direction: 'upload' | 'download' }; accounts: AccountVM[]; bucketsFor(accountId: string): BucketVM[]; validation: 'identical' | 'overlap' | null; plan: { toCopy: number; upToDate: number; bytes: number } | null; planning: boolean; run: { phase: 'listing' | 'copying'; copied: number; total: number; bytesCopied: number; bytesTotal: number; currentKey?: string } | null; result: { copied: number; bytes: number; failed: number; canceled: boolean } | null; on: { change(...): void; chooseDir(): void; preview(): void; run(): void; cancel(): void } })`, `EndpointVM = { accountId: string | null; bucket: string | null; prefix: string }`.

- [ ] **Step 1: Failing tests:** `validation='identical'` shows `sync.identical` and disables Preview; a running copy shows a `ProgressBar` with value `copied`/`total` and the `currentKey`; listing phase shows an indeterminate bar; Cancel calls `on.cancel`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement with `Tabs`, `FormField` + `Select`s, `Input`, `Button`, `ProgressBar`, `Callout` for plan/result. **Step 4:** Run → PASS; mock simulates a run with a timer.
- [ ] **Step 5:** Commit `feat(ui): add sync view`.

### Task 8: Accounts and dashboard views

**Files:** Create `src/renderer/views/accounts/AccountsView.tsx`, `AccountDialogView.tsx`, `src/renderer/views/dashboard/DashboardView.tsx`; Tests alongside; Modify `mocks/MockApp.tsx`, locales.

**Interfaces:**
- Produces: `AccountsView(props: { accounts: AccountVM[]; onAdd(): void; onEdit(id): void; onRemove(id): void; onExport(ids: string[]): void; onImport(): void })`; `AccountDialogView(props: { open: boolean; initial: Partial<AccountVM> & { accessKeyId?: string; pathStyle?: boolean }; editing: boolean; testState: 'idle' | 'testing' | 'ok' | { error: string }; onTest(v): void; onSave(v): void; onClose(): void })`; `DashboardView(props: { accounts: (AccountVM & { bucketCount: number | null; error?: string })[]; totals: { accounts: number; buckets: number; providers: number }; onOpenAccount(id): void; onOpenBucket(id, bucket): void })`.

- [ ] **Step 1: Failing tests:** accounts table lists label/provider/endpoint with row actions Edit/Export/Remove, Remove confirms; dialog hides Endpoint and Path-style for provider `aws`, shows them for `custom`; secret field placeholder `accounts.secretPlaceholder` when editing; dashboard shows three `StatTile`s with the totals and a row with `error` shows `dashboard.loadError`; empty accounts → `EmptyState` with Add account.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement with `DataTable`, `RowActions`, `Dialog`, `FormField`, `Input`, `Select`, `Switch`, `Callout`, `StatTile`, `EmptyState`. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(ui): add accounts and dashboard views`.

### Task 9: Settings view

**Files:** Create `src/renderer/views/settings/SettingsView.tsx`; Test `SettingsView.test.tsx`; Modify `mocks/MockApp.tsx`, locales.

**Interfaces:**
- Produces: `SettingsView(props: { mode: ThemePreference; onModeChange(m): void; language: 'system' | 'en' | 'de' | 'fr'; onLanguageChange(l): void; linkExpiry: 3600 | 86400 | 604800; onLinkExpiryChange(s): void; autoCheck: boolean; onAutoCheckChange(b): void; version: string; encryption: boolean; update: { state: 'idle' | 'checking' | 'upToDate' | 'available' | 'downloading' | 'installerOpened' | 'failed'; version?: string; error?: string }; onCheckUpdate(): void; onInstallUpdate(): void; licenses: { name: string; version: string; license: string }[] })`.

- [ ] **Step 1: Failing tests:** `AppearancePicker` offers only mode (no theme, no density groups); update `available` shows the version and an install button, `downloading` shows an indeterminate `ProgressBar`, `failed` shows `settings.updateInstallFailed`; licenses table filters by package name.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement with the Brix `Settings` layout, `AppearancePicker` (controlled, `groups={['mode']}`), `Select`, `Switch`, `Callout` + `Button` + `ProgressBar` for updates, `DataTable` + `SearchField` for licenses. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(ui): add settings view`. **Mock review gate:** hand the mocks (`npm run mocks`) to the maintainer before Phase 2 is planned.

### Task 10: Transfer registry and upload cancel

**Files:** Create `src/main/transfers/registry.ts`; Test `registry.test.ts`; Modify `src/main/s3/objects.ts` (`uploadObject`), `src/main/ipc/channels.ts`, `src/main/ipc/register.ts`, `src/preload.ts`; Tests `objects.test.ts`, `register.test.ts`.

**Interfaces:**
- Produces: `class TransferRegistry { start(taskId: string): AbortSignal; cancel(taskId: string): boolean; finish(taskId: string): void; has(taskId: string): boolean }`; channel `CH.transferCancel = 's3:transferCancel'` with args `[{ taskId: string }]`, res `Result<{ cancelled: boolean }>`; `uploadObject` args gain `signal?: AbortSignal`; result error code `'Cancelled'` when aborted. The existing `uploadId` is the task id.

- [ ] **Step 1: Failing tests:** registry: `start('a')` then `cancel('a')` → `true` and the signal is aborted; `cancel('missing')` → `false`; `finish` removes it; `start` with an id already running throws. `uploadObject` with an aborted signal → `{ ok: false, code: 'Cancelled' }` and `Upload.abort` was called (mock `@aws-sdk/lib-storage`). `register`: invoking `transferCancel` for a running upload id resolves `{ cancelled: true }` and the upload result is `Cancelled`.
- [ ] **Step 2:** Run `npx vitest run src/main` → FAIL. **Step 3:** Implement; on abort call `upload.abort()` (aborts the multipart upload). **Step 4:** Run → PASS. **Step 5:** Commit `feat(transfer): cancel uploads by task id`.

### Task 11: Download progress and cancel

**Files:** Modify `src/main/s3/objects.ts` (`downloadObject`), `src/main/ipc/channels.ts`, `register.ts`, `src/preload.ts`; Tests `objects.test.ts`, `register.test.ts`.

**Interfaces:**
- Consumes: `TransferRegistry`, `CH.transferCancel` (Task 10).
- Produces: `downloadObject(client, args: { bucket; key; destPath; versionId?; signal?: AbortSignal; onProgress?: (loaded: number, total: number | null) => void })`; IPC `downloadObject` args gain `taskId: string`; `DOWNLOAD_PROGRESS_CHANNEL = 's3:downloadProgress'` with `DownloadProgress { taskId: string; loaded: number; total: number | null }`; preload `onDownloadProgress(cb): () => void`.

- [ ] **Step 1: Failing tests** (temp dir, `aws-sdk-client-mock` returning a `Readable` of 3 × 64 KiB with `ContentLength`): progress callbacks are monotonic and end at `total`; aborting after the first chunk → result `Cancelled` and `existsSync(destPath) === false`; a stream error → result not ok and the partial file removed.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement: pass `signal` to `pipeline` and `client.send(..., { abortSignal })`; count bytes in a `Transform`; `rm(destPath, { force: true })` on failure. **Step 4:** Run → PASS. **Step 5:** Commit `feat(transfer): report download progress and allow cancel`.

### Task 12: Bulk download into a chosen folder

**Files:** Create `src/main/s3/bulkDownload.ts`; Test `bulkDownload.test.ts`; Modify `channels.ts`, `register.ts`, `preload.ts`; Test `register.test.ts`.

**Interfaces:**
- Consumes: `downloadObject` (Task 11), `TransferRegistry` (Task 10), `deps.selectDirectory` (exists).
- Produces: `bulkDownload(client, args: { bucket: string; basePrefix: string; items: { key: string; kind: 'folder' | 'object' }[]; destDir: string; signal?: AbortSignal; onProgress?: (p: BulkProgress) => void }): Promise<Result<{ count: number; skipped: string[] }>>`; `BulkProgress { filesDone: number; filesTotal: number; loaded: number; total: number }`; `safeLocalPath(destDir: string, basePrefix: string, key: string): string | null` (null when the resolved path leaves `destDir`); IPC `CH.downloadMany = 's3:downloadMany'` args `[{ accountId; bucket; basePrefix; items; taskId }]` res `Result<{ dir: string | null; count: number; skipped: string[] }>`; progress on `DOWNLOAD_PROGRESS_CHANNEL` with `taskId` plus `filesDone`/`filesTotal`.

- [ ] **Step 1: Failing tests:** `safeLocalPath('/d', 'a/', 'a/b/c.txt') === '/d/b/c.txt'`; keys `a/../../etc/x` and `/abs` → `null` and appear in `skipped`; unicode key `a/über/ä+b.txt` maps to `/d/über/ä+b.txt`; a folder item is expanded by paging `ListObjectsV2` (two pages) and folder marker keys (`…/`) create directories instead of files; cancel after the first file → `Cancelled`, already finished files stay, the partial file is removed; `downloadMany` with a cancelled folder dialog → `{ dir: null, count: 0 }`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement sequential downloads (no concurrency in this phase), `mkdir -p` per file. **Step 4:** Run → PASS. **Step 5:** Commit `feat(transfer): download a selection into one folder`.

### Task 13: Sync cancel by run id

**Files:** Modify `channels.ts`, `register.ts`, `src/preload.ts`, `src/renderer/components/sync/SyncRunProvider.tsx`, `src/renderer/hooks/useSync.ts`, `useLocalSync.ts`; Tests `register.test.ts`, `SyncRunProvider` / hook tests.

**Interfaces:**
- Produces: `syncRun` / `localSyncRun` args gain `runId: string`; `syncCancel` args `[{ runId: string }]`; `SyncProgress` gains `runId`. One run at a time stays: a new run still aborts the previous one.

- [ ] **Step 1: Failing tests:** start run `r1`, start `r2` (aborts `r1`), `syncCancel({ runId: 'r1' })` → `r2` keeps running and completes; `syncCancel({ runId: 'r2' })` aborts `r2`; progress events carry their `runId`; `SyncRunProvider.cancel()` sends the id of the run it started.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement with a `Map<string, AbortController>` or the `TransferRegistry` from Task 10 (run ids are task ids). **Step 4:** Run → PASS. **Step 5:** Commit `feat(sync): cancel a sync by its run id`.

---

## Phase 2 (planned after mock sign-off)

Wire hooks to views screen by screen (shell → files → detail → bucket settings → sync → accounts → dashboard → settings), delete each replaced component in the same PR, adapt the existing component tests to the views, then merge `feat/brix-gui` into `main`.
