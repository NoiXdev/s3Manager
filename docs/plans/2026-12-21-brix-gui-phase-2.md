# Brix GUI Phase 2 (wiring) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the old renderer with the approved Brix views: each screen gets a connected "screen" component that calls the existing data hooks and renders its presentational view, the replaced old components are deleted, and the Phase 2 must-fix list is closed.

**Architecture:** Views in `src/renderer/views/**` stay presentational (props in, callbacks out, no `window.s3`). New connected components live in `src/renderer/screens/<area>/` and are the only renderer code besides hooks that touches `window.s3` or React Query. App-wide state lives in three places: navigation in a pure reducer (`src/renderer/navigation.ts`), background work in a task store (`src/renderer/tasks/`), toasts in Brix's toast store through `src/renderer/lib/notify.ts`. `App.tsx` becomes the shell screen.

**Tech Stack:** Electron 45 + Forge + Vite 8, React 19, Tailwind 4, TanStack Query, `@noix-dev/brix-react`/`brix-core` 1.5, vitest 5 + Testing Library, TypeScript 6.0.

**Spec:** `docs/specs/2026-12-20-brix-gui-design.md`. Phase 1 decisions and the must-fix list: `docs/plans/2026-12-20-brix-gui-phase-1-followups.md` (decisions R1–R16 stay binding).

## Global Constraints

- All work on `feat/brix-gui`; one commit per task (Conventional Commits, footer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`). Nothing goes to `main`.
- Code, comments, commit messages in English. User-visible strings only through i18n keys, added to all six locales `en, de, fr, pl, nl, ro` (the parity test `src/renderer/i18n/locales.test.ts` must stay green).
- No changes to `src/main/**` or `src/preload.ts` except the download `.part` fix in Task 2.
- No Brix forks, no local patches, no restyling of Brix internals with own utilities. Gaps go upstream as issues (NoiXdev/noix-brix).
- No `slate-*` or `dark:` utilities anywhere in `src/renderer` when the plan ends.
- Views stay presentational: no `window.s3`, no React Query, no hook from `src/renderer/hooks` inside `src/renderer/views/**`.
- Every task ends with `npx vitest run`, `npm run typecheck` and `npm run lint` clean (0 errors).
- Old components are deleted in the task that replaces them, together with their tests; behaviour those tests pinned moves into the new screen's tests (spec anti-goal: keyboard/screen-reader behaviour is adapted, not dropped).
- The mock harness (`mocks/`) keeps building: `npm run mocks` must still start, and `mocks/fixtures.test.ts` stays green.

## Review Focus

1. **Account or bucket switched while work runs** — a running upload/download/sync keeps its tray entry and finishes; it never writes into the newly selected bucket's listing or detail. Test in Task 2 (tasks carry their own accountId/bucket).
2. **The open object disappears** (deleted, moved, renamed, or the prefix changes) — the detail panel closes instead of showing stale data or an error loop. Test in Task 5.
3. **Account removed while it is the selected one** — shell falls back to no account, tree empties, Files shows "select a bucket". Test in Task 9 (reducer test in Task 1).
4. **A listing request fails mid-scroll** (page 3 of 5 errors) — loaded rows stay, the table stops asking for more, an error toast shows, Refresh recovers. Test in Task 4.
5. **Sort by size on a prefix with many pages** — all pages load first (progress row visible), then the sort covers every row; switching back to name order does not reload. Test in Task 4.

---

## File map

| Path | Responsibility |
|------|----------------|
| `src/renderer/navigation.ts` | `NavState`, `navReducer`, `initialNav` — section, account, bucket, prefix, selection, open object, settings tab |
| `src/renderer/lib/notify.ts` | `notify.success/error/fromError` over Brix `toast` |
| `src/renderer/screens/useAppearance.ts` | settings DB mode → `applyMode`; mode writes back to settings |
| `src/renderer/tasks/TasksProvider.tsx` | task store: uploads, downloads, bulk downloads, sync runs, cancel/retry/remove |
| `src/renderer/tasks/taskState.ts` | pure reducer for the task list (progress, finish, cancel mapping) |
| `src/renderer/screens/shell/useBucketTree.ts` | buckets + lazily loaded prefixes → `TreeNavRow[]` |
| `src/renderer/App.tsx` | shell screen: `AppShellView`, quick-add account, create bucket, section switch |
| `src/renderer/screens/files/FilesScreen.tsx` | listing, paging, sort, selection, file actions and their dialogs |
| `src/renderer/screens/files/useListing.ts` | `useObjects` pages → `EntryVM[]`, sort policy |
| `src/renderer/screens/files/ObjectDetailScreen.tsx` | detail hooks → `ObjectDetailView` |
| `src/renderer/screens/bucket/BucketSettingsScreen.tsx` | CORS draft, versioning, Object Lock → `BucketSettingsView` |
| `src/renderer/screens/sync/SyncScreen.tsx` | sync form state, plans, runs through the task store |
| `src/renderer/screens/accounts/AccountsScreen.tsx` | accounts table, add/edit, import/export, remove |
| `src/renderer/screens/dashboard/DashboardScreen.tsx` | `useAllBuckets` → `DashboardView` |
| `src/renderer/screens/settings/SettingsScreen.tsx` | settings, updates, licences → `SettingsView` |

---

### Task 1: Foundation — navigation reducer, notify, appearance, providers

**Files:**
- Create: `src/renderer/navigation.ts`, `src/renderer/navigation.test.ts`, `src/renderer/lib/notify.ts`, `src/renderer/lib/notify.test.ts`, `src/renderer/screens/useAppearance.ts`, `src/renderer/screens/useAppearance.test.tsx`
- Modify: `src/renderer/main.tsx` (mount `BrixProviders`), `src/renderer/App.tsx` (use `useAppearance` instead of `useTheme`)
- Delete: `src/renderer/hooks/useTheme.ts` and its test

**Interfaces:**
- Produces:
  ```ts
  // navigation.ts
  export interface NavState {
    section: Section;               // from views/types
    accountId: string | null;
    bucket: string | null;
    prefix: string;                 // '' = bucket root, else ends with '/'
    selectedKeys: string[];
    openKey: string | null;         // object shown in the detail panel
    detailTab: DetailTab;           // from views/files/ObjectDetailView
    bucketTab: BucketSettingsTab;   // from views/bucket/BucketSettingsView
  }
  export type NavAction =
    | { type: 'section'; section: Section }
    | { type: 'account'; accountId: string | null }
    | { type: 'bucket'; bucket: string | null }            // also switches to section 'files'
    | { type: 'prefix'; prefix: string }
    | { type: 'select'; keys: string[] }
    | { type: 'open'; key: string | null }
    | { type: 'detailTab'; tab: DetailTab }
    | { type: 'bucketTab'; tab: BucketSettingsTab }
    | { type: 'openBucketSettings'; bucket: string }
    | { type: 'accountRemoved'; accountId: string }
    | { type: 'keysGone'; keys: string[] };                // deleted or moved away
  export const initialNav: NavState;                      // section 'files', everything else empty, tabs 'details'/'cors'
  export function navReducer(state: NavState, action: NavAction): NavState;
  // lib/notify.ts
  export const notify: {
    success(title: string): void;
    error(title: string, message?: string): void;
    /** A failed `Result`'s error or a thrown error: the caller's translated title, message `${code}: ${message}` (bare message without a code). */
    fromError(title: string, error: { code?: string; message: string }): void;
  };
  // screens/useAppearance.ts
  export function useAppearance(): { mode: ThemePreference; setMode(mode: ThemePreference): void };
  ```

- [ ] **Step 1: Write the failing reducer tests** in `navigation.test.ts`:
  - `account` clears bucket, prefix, selectedKeys, openKey: `navReducer({...initialNav, accountId:'a', bucket:'b', prefix:'x/', selectedKeys:['x/1'], openKey:'x/1'}, {type:'account', accountId:'c'})` equals `{...initialNav, accountId:'c'}`.
  - `bucket` clears prefix, selection, openKey and sets `section: 'files'`.
  - `prefix` clears `selectedKeys` and `openKey` (must-fix: selection cleared on prefix change).
  - `prefix` to the same prefix returns the same object (`toBe(state)`).
  - `accountRemoved` with the current account behaves like `{type:'account', accountId:null}`; with another account returns the same object.
  - `keysGone(['x/1'])` removes `'x/1'` from the selection and clears `openKey` when it is `'x/1'` or starts with a gone folder key (`'x/'` gone, `openKey: 'x/a.txt'` → `null`).
  - `openBucketSettings('b')` sets `bucket: 'b'`, `section: 'bucketSettings'`, `bucketTab: 'cors'`, keeps the account.
- [ ] **Step 2: Run** `npx vitest run src/renderer/navigation.test.ts` — FAIL (module missing).
- [ ] **Step 3: Implement `navReducer`** — plain switch; return the same state object when nothing changes.
- [ ] **Step 4: Write the failing tests for `notify`** — with `vi.mock('@noix-dev/brix-core', ...)` spying `toast.success`/`toast.error`: `notify.fromError('Upload failed', {code:'AccessDenied', message:'no'})` calls `toast.error('Upload failed', 'AccessDenied: no')`; without a code the message is the bare message.
- [ ] **Step 5: Implement `notify`** in `lib/notify.ts`.
- [ ] **Step 6: Write the failing `useAppearance` test** — with `window.s3.getSettings` resolving `{theme:'dark'}`, the hook calls `applyMode('dark')` (spy on `../appearance`); `setMode('light')` calls `window.s3.setSettings({ theme: 'light' })` and `applyMode('light')`; while settings load the mode is the mirrored one from `localStorage` (`APPEARANCE_KEY`), default `'system'`.
- [ ] **Step 7: Implement `useAppearance`** on top of `useSettings()` (its mutation updates the settings query) and `applyMode`. Replace `useTheme` in `App.tsx`; delete `hooks/useTheme.ts` and its test.
- [ ] **Step 8: Mount `BrixProviders`** in `main.tsx` inside `QueryClientProvider`, passing the current i18n language and re-rendering on `languageChanged` (a small `I18nBrixProviders` wrapper in `main.tsx` using `useTranslation().i18n.language`). Keep the old `ToastProvider` in `App` for now — old components still call `useToast` until they are deleted.
- [ ] **Step 9: Run** `npx vitest run && npm run typecheck && npm run lint` — all green.
- [ ] **Step 10: Commit** `feat(ui): add navigation state, notify and appearance wiring`

---

### Task 2: Task store for uploads and downloads, and the `.part` fix

**Files:**
- Create: `src/renderer/tasks/taskState.ts`, `src/renderer/tasks/taskState.test.ts`, `src/renderer/tasks/TasksProvider.tsx`, `src/renderer/tasks/TasksProvider.test.tsx`
- Modify: `src/main/s3/objects.ts` (the `.part` fix), `src/main/s3/download.test.ts`
- Modify: `src/renderer/main.tsx` (mount `TasksProvider` inside `BrixProviders`)

**Interfaces:**
- Consumes: `notify` (Task 1); preload `uploadObject`, `downloadObject`, `downloadMany`, `transferCancel`, `onUploadProgress`, `onDownloadProgress`, `getDropPath`.
- Produces:
  ```ts
  // taskState.ts — pure, no window.s3
  export type TaskAction =
    | { type: 'start'; task: TaskVM }
    | { type: 'progress'; id: string; loaded: number; total: number | null; filesDone?: number; filesTotal?: number }
    | { type: 'finish'; id: string; outcome: 'done' | 'cancelled' | { error: string } }
    | { type: 'remove'; id: string }
    | { type: 'clearFinished' };
  export function taskReducer(tasks: TaskVM[], action: TaskAction): TaskVM[];
  /** `Cancelled` → 'cancelled'; any other failure → { error: `${code}: ${message}` }. */
  export function outcomeOf(result: { ok: true } | { ok: false; error: { code: string; message: string } }): 'done' | 'cancelled' | { error: string };

  // TasksProvider.tsx
  export interface UploadRequest { accountId: string; bucket: string; prefix: string; files: DroppedFile[] }
  export interface DownloadRequest { accountId: string; bucket: string; key: string; versionId?: string }
  export interface BulkDownloadRequest {
    accountId: string; bucket: string; basePrefix: string;
    items: { key: string; kind: 'folder' | 'object'; size?: number }[];
    conflict: 'skip' | 'overwrite' | 'keepBoth';
  }
  export interface TasksApi {
    tasks: TaskVM[];
    upload(req: UploadRequest): void;          // one task per file, label = the file's path
    download(req: DownloadRequest): void;      // label = object name
    downloadMany(req: BulkDownloadRequest): void; // one task, label from i18n `tasks.bulkDownload` with count
    cancel(id: string): void;
    retry(id: string): void;                   // re-runs the original request as a new task, removes the old one
    remove(id: string): void;
    clearFinished(): void;
  }
  export function TasksProvider(props: { children: ReactNode }): JSX.Element;
  export function useTasks(): TasksApi;
  ```
  Task 8 adds `runSync` and `syncRun` to `TasksApi`; keep the provider's internals open for a third task kind (a `cancelers: Map<string, () => void>` keyed by task id).

- [ ] **Step 1: Write the failing reducer tests** in `taskState.test.ts`:
  - `progress` with `total: null` keeps `total: null` and updates `loaded` (must-fix: renderer handles `total: null`).
  - `progress` with `filesDone: 2, filesTotal: 5` stores both.
  - `progress` for an unknown id or a finished task returns the same array (`toBe`).
  - `finish` with `'cancelled'` sets `state: 'cancelled'` and no `error`.
  - `clearFinished` keeps `queued`/`running`, drops `done`/`failed`/`cancelled`.
  - `outcomeOf({ok:false, error:{code:'Cancelled', message:'Upload cancelled'}})` is `'cancelled'` (must-fix: `Cancelled` is not an error).
- [ ] **Step 2: Run** `npx vitest run src/renderer/tasks/taskState.test.ts` — FAIL.
- [ ] **Step 3: Implement `taskReducer` and `outcomeOf`.**
- [ ] **Step 4: Write the failing provider tests** in `TasksProvider.test.tsx` (stub `window.s3`, render a probe component using `useTasks()`):
  - `upload` of two files calls `uploadObject` twice with `key: prefix + path`, `filePath: getDropPath(file)`, a fresh `uploadId`, and shows two `running` tasks; an `onUploadProgress` event for one moves its `loaded`.
  - after an upload finishes with `{ ok:false, error:{ code:'Cancelled' } }` the task is `cancelled` **and** the objects query for that account/bucket is invalidated (spy on `QueryClient.invalidateQueries` with `queryKey: ['objects', accountId, bucket]`). Comment in the code: a single PutObject may still commit after the abort.
  - `cancel(id)` of an upload calls `transferCancel({ taskId: id })`.
  - `download` that resolves `{ ok:true, data:{ path:null } }` (save dialog dismissed) removes the task silently (no toast, no tray entry left).
  - `downloadMany` progress events with `filesDone/filesTotal` reach the task; a result with `conflicts: ['a.txt']` and `skipped: ['a.txt']` shows one warning toast naming the count.
  - **Review Focus 1:** an upload started for `{accountId:'a', bucket:'b'}` keeps those values for its invalidation even after a re-render of the provider with other UI state; assert the invalidated key is `['objects','a','b']`.
  - `retry(id)` on a failed download calls `downloadObject` again with the same key and replaces the failed task.
- [ ] **Step 5: Implement `TasksProvider`**: `useReducer(taskReducer)`, progress subscriptions in one effect, a `requests` ref (`Map<taskId, () => void>` restarting the request for `retry`), toasts through `notify` (failure → `notify.fromError(t('tasks.failed', { label }), error)`; bulk done → `notify.success(t('tasks.bulkDone', { count }))`). Add the i18n keys `tasks.failed`, `tasks.bulkDownload`, `tasks.bulkDone`, `tasks.conflictsSkipped` in all six locales.
- [ ] **Step 6: Write the failing main-process test** in `src/main/s3/download.test.ts`: when the exclusive open of the `.part` file fails with `EEXIST`, the error path does not try to `unlink` any `.part` path (spy on `fs.promises.unlink` / the module's remover; assert not called with the colliding path).
- [ ] **Step 7: Fix `src/main/s3/objects.ts`**: assign `partPath` only in the write stream's `'open'` handler (the stream opened with `flags: 'wx'`), so cleanup never removes a file this run did not create (must-fix: set the `.part` path after the exclusive open).
- [ ] **Step 8: Mount `TasksProvider`** in `main.tsx` inside `BrixProviders`.
- [ ] **Step 9: Run** the full suite, typecheck, lint — green.
- [ ] **Step 10: Commit** `feat(ui): add the task store for uploads and downloads`

---

### Task 3: Shell screen

**Files:**
- Create: `src/renderer/screens/shell/useBucketTree.ts`, `src/renderer/screens/shell/useBucketTree.test.tsx`
- Modify: `src/renderer/App.tsx` (rewritten), `src/renderer/App.test.tsx` (rewritten)
- Delete (with tests): `components/SectionNav.tsx`, `components/AppLogo.tsx`, `components/accounts/AccountSelect.tsx`, `components/accounts/QuickAddAccountDialog.tsx`, `components/buckets/BucketSelect.tsx`, `components/buckets/CreateBucketDialog.tsx`, `components/sync/SyncStatus.tsx`

**Interfaces:**
- Consumes: `navReducer` (Task 1), `useTasks` (Task 2), `AppShellView`, `AccountDialogView`, `CreateBucketDialogView`, `splitTreeKey` (`views/files/drag.ts`), hooks `useAccounts`, `useCreateAccount`, `useTestConnection`, `useBuckets`, `useCreateBucket`.
- Produces:
  ```ts
  // useBucketTree.ts — row keys follow AppShellView: bucket rows `bucket`, folder rows `bucket/prefix/`
  export function useBucketTree(accountId: string | null): {
    rows: TreeNavRow[];
    loadChildren(key: string): void;   // lists the folder's subfolders once; cached per account
    refresh(bucket: string, prefix: string): void; // re-lists one level after a move or new folder
  };
  // App.tsx
  export function App(): JSX.Element;
  /** What the shell hands the screens; Files uses it for tree drops (Task 5). */
  export interface ShellContext { nav: NavState; dispatch: Dispatch<NavAction> }
  ```
  `App` passes `nav`/`dispatch` to screens as props (no context). Until a section's own task lands, `App` renders the old component for it: `bucketSettings` → old `CorsEditor`, `VersioningEditor`, `ObjectLockEditor` stacked; `sync` → old `SyncSection` (kept mounted after first visit, as today); `accounts` → `ConnectionsScreen`; `dashboard` → `Dashboard`; `settings` → old `SettingsScreen`; `files` → old `FileBrowser` + `MetadataPanel`. Each later task swaps one line.

- [ ] **Step 1: Write the failing tree test**: with `listBuckets` → `['assets','logs']` the rows are two bucket rows with `hasChildren: true`; `loadChildren('assets')` calls `listObjects({ prefix:'' , bucket:'assets'})` once and adds `assets/img/` as a child row; a second call does not list again; switching account drops the cached children.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement `useBucketTree`** with React Query (`queryKey: ['tree', accountId, bucket, prefix]`), folder rows only, first page only (a tree is navigation, not a listing).
- [ ] **Step 4: Rewrite `App.test.tsx`** (keep its `window.s3` stub, add `onDownloadProgress`, `transferCancel`), failing first:
  - the account select lists "AWS prod"; choosing it shows the bucket `assets` in the tree; selecting the tree row shows the Files section for `assets`.
  - "Add account" in the account select opens the account dialog; saving calls `accounts.create` and selects the new account.
  - "Create bucket" opens the dialog; creating calls `createBucket` and selects the new bucket.
  - a running download task (trigger via `useTasks().download` from a test-only probe, or by stubbing `downloadObject` to stay pending and clicking Download in Files once Task 5 exists — for now use the probe) shows in the tray with `shell.taskFiles` text when the progress event carries `filesDone/filesTotal`, and without a percentage when `total` is `null`.
  - tray Cancel on that task calls `transferCancel({ taskId })`.
- [ ] **Step 5: Rewrite `App.tsx`**: `useReducer(navReducer, initialNav)`, account select → `dispatch({type:'account'})`, tree select → `splitTreeKey` → `bucket` then `prefix`, section nav → `section`, tray ← `useTasks()`, `treeRowActions` gives "Bucket settings" on bucket rows (`openBucketSettings`). Tree move/drop handlers are no-ops in this task (Task 5 wires them). Copyright line stays as `AppShellView` draws it.
- [ ] **Step 6: Delete** the listed old components and tests; fix imports.
- [ ] **Step 7: Run** full suite, typecheck, lint — green. **Step 8: Commit** `feat(ui): wire the Brix app shell`

---

### Task 4: Files screen — listing, paging, sort, selection

**Files:**
- Create: `src/renderer/screens/files/useListing.ts`, `src/renderer/screens/files/useListing.test.tsx`, `src/renderer/screens/files/FilesScreen.tsx`, `src/renderer/screens/files/FilesScreen.test.tsx`
- Modify: `src/renderer/App.tsx` (files section renders `FilesScreen`), `src/renderer/views/files/FilesView.tsx` (+ test) for the select-all note, locales
- Delete (with tests): `components/files/FileBrowser.tsx`, `components/files/Breadcrumb.tsx`, `components/files/DropZone.tsx`, `components/files/UploadsPanel.tsx`, `lib/sortEntries.ts` if nothing else imports it

**Interfaces:**
- Consumes: `useObjects` (paged `useInfiniteQuery`), `NavState`/`NavAction`, `FilesView`.
- Produces:
  ```ts
  export function useListing(accountId: string | null, bucket: string | null, prefix: string, sort: TableSort): {
    entries: EntryVM[];          // folders first, then objects
    state: 'ready' | 'loading' | 'empty' | 'error';
    hasMore: boolean;
    loadingMore: boolean;        // true while a page or a sort's full load runs
    loadMore(): void;            // no-op while loading, after an error, or without more pages
    refresh(): void;
  };
  export interface FilesScreenProps {
    nav: NavState;
    dispatch: Dispatch<NavAction>;
    detail?: ReactNode;          // the detail panel (Task 6); Task 5 fills actions
  }
  export function FilesScreen(props: FilesScreenProps): JSX.Element;
  ```
  Sort policy (spec, builder's call "Sorting with scroll loading"): `sort === null` or name ascending = server order, page by page. Size or last-modified: fetch every remaining page (`fetchNextPage` until `hasNextPage` is false) with `loadingMore: true`, then sort all rows client-side; folders stay first. Name descending = reverse of the fully loaded list (same full-load rule).

- [ ] **Step 1: Write the failing `useListing` tests** (stub `listObjects` with three pages of 2 files, tokens `t1`,`t2`):
  - initial state shows page 1's entries, `hasMore: true`; `loadMore()` adds page 2.
  - **Review Focus 5:** `sort = { column:'size', direction:'desc' }` triggers pages 2 and 3 without `loadMore`, `loadingMore` is true meanwhile, and the final `entries` are all six files by size descending; changing back to `null` keeps the six entries without another `listObjects` call.
  - **Review Focus 4:** page 2 rejects with `{ ok:false, error:{ code:'Network', message:'down' } }`: page-1 entries stay, `state` stays `'ready'`, `hasMore` becomes false (no endless retry), `notify.error` called once; `refresh()` lists from the first page again.
  - empty bucket → `state: 'empty'`; no bucket → `state: 'ready'` with no entries and no call.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement `useListing`** (maps `FolderEntry`/`FileEntry` to `EntryVM`; folder key = its prefix).
- [ ] **Step 4: Select-all note** — failing view test in `FilesView.test.tsx`: with `hasMore: true` and every loaded row selected, the selection group shows `t('files.selectionLoadedOnly', { count })` ("{{count}} loaded entries selected — more load as you scroll"); with `hasMore: false` it does not. Select-all keeps selecting loaded rows only (must-fix: define and label select-all). Add the key in six locales; implement in the existing selection group.
- [ ] **Step 5: Write the failing `FilesScreen` tests**: rows render from the listing; clicking a folder row dispatches `prefix`; selecting rows dispatches `select`; opening an object row dispatches `open`; a prefix change clears the selection (reducer, asserted through the screen: select a row, navigate via breadcrumb, selection count gone); `bucketSettings` action dispatches `openBucketSettings`; `refresh` lists again.
- [ ] **Step 6: Implement `FilesScreen`** for these actions; other actions are no-ops until Task 5 (leave a single `switch` with the remaining cases falling through to nothing — Task 5 fills them). Keep the old `MetadataPanel` as `detail` until Task 6.
- [ ] **Step 7: Swap the files section in `App.tsx`, delete the listed old components.**
- [ ] **Step 8: Run** full suite, typecheck, lint — green. **Step 9: Commit** `feat(ui): wire the files listing`

---

### Task 5: Files screen — actions and dialogs

**Files:**
- Create: `src/renderer/screens/files/useFileOps.ts`, `src/renderer/screens/files/useFileOps.test.tsx`
- Modify: `src/renderer/screens/files/FilesScreen.tsx` (+ test), `src/renderer/App.tsx` (tree move/drop), locales
- Delete (with tests): `components/files/UploadLinkDialog.tsx`, `components/transfer/NameDialog.tsx`, `components/transfer/MoveDialog.tsx`, `components/transfer/FolderPicker.tsx`, `hooks/useObjectActions.ts`, `hooks/useUploads.ts`

**Interfaces:**
- Consumes: `useTasks().upload/download/downloadMany` (Task 2), `pickFiles` from `@noix-dev/brix-core` (`{ folder: true }` for "Upload folder"), `useTransfer` (createFolder, moveObject, moveFolder), preload `deleteObject`, `deleteFolder`, `presignPut`, `NameDialogView`, `MoveDialogView`, `UploadLinkDialogView`, `DownloadConflictDialogView`, `useBucketTree().refresh` (Task 3).
- Produces: `export function useFileOps(accountId: string, bucket: string): { move(keys: string[], targetPrefix: string): Promise<void>; remove(keys: string[]): Promise<void> }` in `src/renderer/screens/files/useFileOps.ts` — used by `FilesScreen` and by `App` for tree drops. Moves and deletes run as a loop over the existing channels (spec: bulk delete/move use existing channels), one failure does not stop the rest, the summary toast names how many failed.

- [ ] **Step 1: Write the failing tests** in `FilesScreen.test.tsx` and `useFileOps.test.tsx`:
  - Upload → `pickFiles` (mock the module) resolving two files → `useTasks().upload` with the current prefix; "Upload folder" passes `{ folder: true }`.
  - Desktop drop on folder row `img/` uploads into `img/`.
  - New folder → dialog → `createFolder({ prefix, name })`, tree level refreshed.
  - Rename object `a.txt` to `b.txt` → `moveObject({ sourceKey:'a.txt', destKey:'b.txt' })`; rename folder `img/` → `moveFolder({ sourcePrefix:'img/', destPrefix:'pics/' })`.
  - Move two keys via the dialog → two move calls; one failing → both attempted, one error toast "1 of 2 not moved".
  - Delete (after the view's confirm) → `deleteObject` for objects, `deleteFolder` for folder keys; then `dispatch({type:'keysGone', keys})`. **Review Focus 2:** with the deleted object open, the detail panel is gone after the delete.
  - Download one object → `useTasks().download`; download a folder or several keys → the conflict dialog opens **first**, Continue → `downloadMany({ conflict })` with the chosen policy (must-fix: conflict policy asked before the folder dialog — the folder dialog is opened by main inside `downloadMany`).
  - Upload link → dialog; Generate → `presignPut({ key: prefix + fileName, expiresIn })`; Copy writes the URL to the clipboard and toasts.
  - Tree drop in `App`: `onTreeMove(['a.txt'], 'img/')` calls `move`; `onTreeDropFiles(files, 'img/')` calls `upload`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** `useFileOps`, the dialog state in `FilesScreen` (one `OpenDialog` union as in `mocks/FilesSection.tsx`), and the tree handlers in `App`.
- [ ] **Step 4: Delete the listed old files.** `FilesScreen` toasts go through `notify`.
- [ ] **Step 5: Run** full suite, typecheck, lint — green. **Step 6: Commit** `feat(ui): wire file actions and dialogs`

---

### Task 5b: F5 refreshes the current screen (from PR #84 / issue #83)

Added 2026-12-21 at the maintainer's request. PR #84 (external contributor vanboom) adds this to the old UI and cannot merge onto the new one; this task rebuilds its behaviour on the new navigation state.

**Files:**
- Create: `src/renderer/screens/useF5Refresh.ts`, `src/renderer/screens/useF5Refresh.test.tsx`
- Modify: `src/renderer/App.tsx` (mount the hook)

**Interfaces:**
- Consumes: `NavState` (Task 1); the query-key helpers in `src/renderer/hooks/*` (`objectsKey`, `bucketsKey`, `accountsKey`, `corsKey`, `objectLockKey`, `bucketVersioningKey`, `objectVersionsKey`, and the keys the object-detail hooks use); the tree's `['tree', accountId, …]` keys (Task 3).
- Produces: `export function refreshKeys(nav: NavState): QueryKey[]` and `export function useF5Refresh(nav: NavState): void`.

Keys per section: `files` → the current listing, the account's buckets, the current tree level, and — with `openKey` set — every query of the open object's detail panel (head, visibility, versions, ACL, metadata, retention, legal hold) plus the bucket's Object Lock config; `bucketSettings` → CORS, versioning, Object Lock of `nav.bucket`; `dashboard` → accounts and all buckets (`['buckets']`); `accounts` → accounts; `sync` → accounts and buckets; `settings` → settings and app info. Keys of a missing account/bucket are left out.

- [ ] **Step 1: Write the failing tests**: `refreshKeys` for each section (exact key lists, including the `openKey` case and the no-bucket case); the hook invalidates exactly those keys on F5 (`invalidateQueries` spy, one call per key); `preventDefault` is called; nothing happens on F5 with a modifier, on an auto-repeat (`event.repeat`), or while a dialog is open (an element with `role="dialog"` or `role="alertdialog"` in the document); the listener is removed on unmount.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** with one `keydown` listener on `window`; read the latest `nav` from a ref so the listener is attached once.
- [ ] **Step 4: Mount** `useF5Refresh(nav)` in `App.tsx`.
- [ ] **Step 5: Run** full suite, typecheck, lint — green. **Step 6: Commit** `feat(ui): refresh the current screen with F5` with an extra trailer `Co-authored-by: vanboom <dvboom@hotmail.com>` before the Claude footer (the behaviour comes from PR #84).

---

### Task 6: Object detail screen

**Files:**
- Create: `src/renderer/screens/files/ObjectDetailScreen.tsx`, `src/renderer/screens/files/ObjectDetailScreen.test.tsx`
- Modify: `src/renderer/screens/files/FilesScreen.tsx` (renders it as `detail`), `src/renderer/views/files/ObjectDetailView.tsx` and `views/files/detail/VersionsTab.tsx` (+ tests) for the layout fixes
- Delete (with tests): `components/files/MetadataPanel.tsx`, `MetadataDialog.tsx`, `PermissionsDialog.tsx`, `VersionsDialog.tsx`, `RetentionSection.tsx`

**Interfaces:**
- Consumes: `useObjectDetails`, `useObjectVersions`, `useObjectAcl`, `useObjectMetadataEditor`, `useObjectRetention`, `useObjectLock` (bucket: is Object Lock on), `useTasks().download`, preload `presignGet`, `setObjectVisibility`, `restoreObjectVersion`, `deleteObjectVersion`, `removeDeleteMarker`, settings `presignExpirySeconds`.
- Produces: `export function ObjectDetailScreen(props: { accountId: string; bucket: string; objectKey: string; tab: DetailTab; onTabChange(tab: DetailTab): void; onClose(): void }): JSX.Element`

- [ ] **Step 1: Write the failing tests**:
  - Stable references (must-fix): render, type into a metadata field (draft), trigger a re-render with unchanged query data (`rerender`), the draft text is still there. Same for grants. Achieve by `useMemo` over the query's `data` object, never building `grants`/`metadata`/`retention` inline.
  - Copy URL → `presignGet({ expiresIn: <settings value> })`, clipboard, success toast.
  - Visibility toggle → `setObjectVisibility`; versions: restore / delete (confirm in view) / download a version (`useTasks().download({ versionId })`).
  - Save metadata → `updateObjectMetadata`; after success the listing query is invalidated (ETag and last-modified change).
  - Retention tab with Object Lock off shows the inert note (R8).
  - `headObject` failing with `NotFound` calls `onClose` (Review Focus 2, object vanished elsewhere).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: View fixes** with failing view tests first: the detail `Tabs` get `overflow="wrap"` (Brix's default `scroll` hides "Retention" off the edge of the narrow panel; wrapped, all five labels show in full in every locale — assert the prop reaches the bar's `data-overflow`/class Brix sets for wrap); in `VersionsTab` the size column is `alwaysVisible` with no truncation and the version id column truncates instead (assert size cell has no `truncate` class). Check the result in the mock at 1400×900 in `de` and `fr`.
- [ ] **Step 4: Implement `ObjectDetailScreen`; render it from `FilesScreen` when `nav.openKey` is set; delete the old components.**
- [ ] **Step 5: Run** full suite, typecheck, lint — green. **Step 6: Commit** `feat(ui): wire the object detail panel`

---

### Task 7: Bucket settings screen

**Files:**
- Create: `src/renderer/screens/bucket/BucketSettingsScreen.tsx`, `src/renderer/screens/bucket/BucketSettingsScreen.test.tsx`
- Modify: `src/renderer/App.tsx`, `src/renderer/views/bucket/CorsTab.tsx` (+ test), `src/renderer/views/bucket/corsJson.test.ts`
- Delete (with tests): `components/cors/CorsEditor.tsx`, `CorsRuleCard.tsx`, `StringListEditor.tsx`, `components/cors/corsJson.ts`, `components/objectlock/ObjectLockEditor.tsx`, `components/versioning/VersioningEditor.tsx`

**Interfaces:**
- Consumes: `useCors`, `useBucketVersioning`, `useObjectLock`, `parseCorsRules`/`serializeCorsRules` from `views/bucket/corsJson.ts`, `BucketSettingsView`, `ConfirmDialog` inside the view for Clear/Remove.
- Produces: `export function BucketSettingsScreen(props: { accountId: string; bucket: string; tab: BucketSettingsTab; onTabChange(tab: BucketSettingsTab): void; onBack(): void }): JSX.Element`

- [ ] **Step 1: Write the failing tests**:
  - CORS loads into the form; editing then Save → `putBucketCors` with the rules; Clear (confirmed) → `deleteBucketCors`.
  - JSON mode: typing invalid JSON sets `jsonError` and disables switching back to Form; valid JSON → Form shows the parsed rules (JSON→form test, must-fix).
  - Round trip (in `corsJson.test.ts`): `parseCorsRules(serializeCorsRules(rules))` deep-equals `rules` for a rule set with every field filled and one with `maxAgeSeconds: null` and empty lists.
  - Max age (must-fix): in `CorsTab.test.tsx`, typing `1`, `2`, Backspace, `0` into Max age shows `10` and reports `maxAgeSeconds: 10`; clearing the field shows an empty field and reports `null`; typing `-` keeps `-` visible and reports `null`. Implement with a local string state per rule that syncs from props only when the parsed prop value differs from the parsed local value.
  - Versioning Enable/Suspend → `putBucketVersioning`; Object Lock save/remove → `putObjectLockConfig`.
  - Back returns to Files for the same bucket.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** the screen (draft state owned here, as `CorsDraft`'s doc comment requires) and the max-age fix.
- [ ] **Step 4: Swap the section in `App.tsx`; delete the old editors.**
- [ ] **Step 5: Run** full suite, typecheck, lint — green. **Step 6: Commit** `feat(ui): wire bucket settings`

---

### Task 8: Sync screen and sync tasks

**Files:**
- Create: `src/renderer/screens/sync/SyncScreen.tsx`, `src/renderer/screens/sync/SyncScreen.test.tsx`
- Modify: `src/renderer/tasks/TasksProvider.tsx` (+ test), `src/renderer/App.tsx`, `src/renderer/views/sync/SyncView.tsx` (+ test)
- Delete (with tests): `components/sync/SyncSection.tsx`, `SyncScreen.tsx`, `LocalSyncScreen.tsx`, `SyncRunProvider.tsx`, `EndpointPicker.tsx`, `LocalFolderPicker.tsx`, `components/ui/Combobox.tsx` if unused

**Interfaces:**
- Consumes: `useSync` (bucket plan), `useLocalSync` (local plan), preload `runSync`, `localSyncRun`, `cancelSync`, `onSyncProgress`, `selectSyncDirectory`, `useBuckets` per account for `bucketsFor`.
- Produces — added to `TasksApi`:
  ```ts
  runSync(req: { kind: 'bucket'; source: Endpoint; dest: Endpoint } | { kind: 'local'; args: LocalSyncArgs }, label: string): Promise<SyncResult | null>; // null when it failed
  /** The active run, for the Sync screen's progress; null when none runs. One sync at a time (main's sync slot). */
  syncRun: { runId: string; progress: SyncProgress } | null;
  lastSyncResult: SyncResult | null;
  ```
  The run is a tray task with `kind: 'sync'`, `id = runId`; progress maps to `loaded = bytesCopied`, `total = bytesTotal` (null while listing), `filesDone = copied`, `filesTotal = total`. `cancel(id)` for a sync task calls `cancelSync({ runId: id })` (must-fix: cancel routing). Canceled result → task `cancelled`.

- [ ] **Step 1: Write the failing provider tests**: `runSync` creates a running `sync` task; a progress event maps as above; `cancel(runId)` calls `cancelSync({ runId })` and not `transferCancel`; a result with `canceled: true` → `cancelled`; a progress event with another `runId` is ignored.
- [ ] **Step 2: Write the failing screen tests**: endpoints pick accounts/buckets; Preview → plan with sample; Run → progress bar from `syncRun`; tabs are disabled while a run is active (must-fix — view change: `SyncView` gets `running` from `run !== null` and disables the `Tabs` triggers; failing test in `SyncView.test.tsx` that clicking "Local" during a run does not call `onTabChange`); leaving the Sync section and coming back still shows the running progress (state lives in the task store, so the screen need not stay mounted).
- [ ] **Step 3: Run** — FAIL. **Step 4: Implement**; drop the "keep sync mounted" logic from `App.tsx`.
- [ ] **Step 5: Delete the old sync components.**
- [ ] **Step 6: Run** full suite, typecheck, lint — green. **Step 7: Commit** `feat(ui): wire sync and show runs in the task tray`

---

### Task 9: Accounts screen

**Files:**
- Create: `src/renderer/screens/accounts/AccountsScreen.tsx`, `src/renderer/screens/accounts/AccountsScreen.test.tsx`
- Modify: `src/renderer/App.tsx`
- Delete (with tests): `components/connections/ConnectionsScreen.tsx`, `components/accounts/AccountForm.tsx`, `ImportAccountsDialog.tsx`, `ExportAccountsDialog.tsx`, `ProviderBadge.tsx`

**Interfaces:**
- Consumes: `useAccounts`, `useCreateAccount`, `useUpdateAccount`, `useRemoveAccount`, `useTestConnection`, `useExportAccounts`, `useImportAccounts`, `useImportPreview`, preload `saveTextFile`, `openTextFile`, the four account views.
- Produces: `export function AccountsScreen(props: { onAccountRemoved(id: string): void }): JSX.Element` — `App` passes `(id) => dispatch({ type:'accountRemoved', accountId:id })`. `App` reuses the same add/edit dialog wiring: extract `useAccountDialog()` in `src/renderer/screens/accounts/useAccountDialog.ts` returning `{ open(id?: string): void; dialog: ReactNode }` and use it in both places (the shell's quick add from Task 3 moves onto it).

- [ ] **Step 1: Write the failing tests**: table lists accounts; Add → dialog → Test (`accounts.test`) shows ok/error → Save (`accounts.create`); Edit with an empty secret sends no secret change; Remove (view confirm) → `accounts.remove` and `onAccountRemoved(id)` (**Review Focus 3**: in `App.test.tsx`, removing the selected account empties the tree and Files shows "select a bucket"); Export selected → password → Generate → Copy / Download (`saveTextFile`); Import → load file (`openTextFile`) → preview → duplicate mode → Import.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement**; move the shell's quick add onto `useAccountDialog`.
- [ ] **Step 4: Swap the section; delete the old components.**
- [ ] **Step 5: Run** full suite, typecheck, lint — green. **Step 6: Commit** `feat(ui): wire accounts`

---

### Task 10: Dashboard and Settings screens

**Files:**
- Create: `src/renderer/screens/dashboard/DashboardScreen.tsx` (+ test), `src/renderer/screens/settings/SettingsScreen.tsx` (+ test)
- Move: `src/renderer/components/settings/licenses.generated.json` → `src/renderer/screens/settings/licenses.generated.json`; update `scripts/generate-licenses.mjs` (its `outFile`) and `mocks/SettingsSection.tsx`
- Modify: `src/renderer/App.tsx`, `src/renderer/components/StartupUpdateCheck.tsx` → move to `src/renderer/screens/settings/StartupUpdateCheck.tsx` using `notify`
- Delete (with tests): `components/dashboard/*`, `components/settings/SettingsScreen.tsx`, `components/settings/LicensesList.tsx`

**Interfaces:**
- Consumes: `useAccounts`, `useAllBuckets`, `useSettings`, `useAppearance` (Task 1), `useLanguage`, `useUpdateCheck`, `useDownloadUpdate`, preload `getAppInfo`, `openExternal`.
- Produces: `DashboardScreen(props: { onOpenAccount(id: string): void; onOpenBucket(id: string, bucket: string): void; onAddAccount(): void })`, `SettingsScreen(): JSX.Element`.

- [ ] **Step 1: Write the failing tests**: dashboard totals (accounts, distinct bucket count, distinct providers), loading and error rows, a bucket link dispatches account + bucket; settings: mode change → `useAppearance().setMode`, language → `setSettings({ language })`, link expiry → `setSettings({ presignExpirySeconds })`, auto-check switch → `setSettings({ autoCheckUpdates })`, Check for updates → states `checking` → `upToDate` / `available`, Install (installer only) → `downloadUpdate`, release link → `openExternal`; licences list filters.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement**, move the licence JSON and the generator path, run `node scripts/generate-licenses.mjs` once to confirm it writes the new path (then `git diff --stat` shows only the move).
- [ ] **Step 4: Swap both sections; delete the old components.**
- [ ] **Step 5: Run** full suite, typecheck, lint — green. **Step 6: Commit** `feat(ui): wire dashboard and settings`

---

### Task 11: Remove the old UI layer and close out

**Files:**
- Delete (with tests): everything left in `src/renderer/components/**` (expected: `ui/Modal.tsx`, `ui/ConfirmDialog.tsx`, `ui/ToastProvider.tsx`, `ui/Combobox.tsx` if still there), unused hooks and `lib/` helpers (check with `npx ts-prune` or grep), unused i18n keys of deleted components (in all six locales together)
- Modify: `src/renderer/App.tsx` (drop `ToastProvider`), `vitest.setup.ts` comment (it names `useTheme`)
- Create: `docs/plans/2026-12-21-brix-gui-translation-review.md`

- [ ] **Step 1: Gate checks, each must print nothing:**
  - `grep -rn "slate-\|dark:" src/renderer --include=*.tsx --include=*.ts`
  - `grep -rln "components/" src/renderer mocks --include=*.tsx --include=*.ts`
  - `grep -rn "window.s3\|@tanstack/react-query\|/hooks/" src/renderer/views`
  - `test -d src/renderer/components && echo still-there`
- [ ] **Step 2: Unused i18n keys** — list keys in `en.json` not referenced in `src/` or `mocks/` (a throwaway script in the scratchpad, not committed); remove them from all six locales; the parity test stays green.
- [ ] **Step 3: Translation review list** — write `docs/plans/2026-12-21-brix-gui-translation-review.md` with every key added on `feat/brix-gui` (diff of `en.json` against `main`), and its pl/nl/ro text side by side, for a native speaker (must-fix item: this pass needs a person; the plan only prepares it).
- [ ] **Step 4: Real-app smoke run** — `npm start`, then in the Electron window: choose an account, open a bucket, scroll a large prefix, sort by size, upload a file (see the tray), cancel a download, open an object's five tabs, open bucket settings, run a sync preview, switch language to `de` and mode to dark. Record what was checked in the commit body; anything broken becomes a fix in this task.
- [ ] **Step 5: Run** full suite, typecheck, lint — green. **Step 6: Commit** `refactor(ui): remove the old renderer components`

---

## Outside this plan

- Native-speaker pass over pl/nl/ro (a person, from the list in Task 11).
- Brix upstream: NoiXdev/noix-brix#159 (inspector frame, R6), #160 (nl/ro catalogues).
- Merging `feat/brix-gui` into `main` and the Dependabot PRs #88/#89 (need the maintainer's `gh auth refresh -h github.com -s workflow`).
