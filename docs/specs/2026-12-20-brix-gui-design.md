# Brix GUI redesign — design

Status: approved for implementation (2026-12-20). Mocks are the first deliverable and need sign-off before the migration starts.

## Intent

Move the whole renderer from hand-rolled Tailwind components to the Brix design system (`@noix-dev/brix-react` 1.5) and use the move to tidy up the app's structure: fewer modal dialogs, a clearer split between "browse files" and "configure a bucket", and visible background work. The look should match the other NoiX products that already use Brix.

The Electron → Tauri switch is a separate, later project (see "Tauri" below). This redesign stays on Electron and must not depend on it.

## Goals

- Every screen built from Brix components and tokens; no own `slate-*`/`dark:` utility styling left in feature components.
- New layout (below), first as clickable mocks with static data, signed off by the maintainer before any production screen is migrated.
- All current features kept (inventory in `src/renderer/i18n/locales/en.json`).
- Large prefixes stay fast: the file list uses `DataTable` windowing and loads pages on scroll instead of a "Load more" button.
- Background work (uploads, downloads, syncs) visible from every screen.

## Non-goals

- No change to the main process, IPC channels or preload API (`src/main/ipc/channels.ts`, `src/preload.ts`) beyond the transfer additions listed under "Backend additions".
- No new S3 features in this project.
- No Tauri work.

## Anti-goals

- A half-migrated app where Brix and the old styling sit side by side in one release.
- Losing keyboard or screen-reader behaviour the current screens have (the existing tests encode it; they are adapted, not deleted).
- Brix forks or local patches of Brix components. Gaps go upstream as issues.

## Constraints

- React 19, Tailwind 4, Vite (Electron Forge plugin). Brix ships `.tsx` source compiled by the app's Vite.
- The three Brix stylesheet lines must live in one CSS file (`src/renderer/index.css`).
- Optional peers only where used: CodeMirror (CORS JSON), react-aria + `@internationalized/date` (retention date), chart.js only if the dashboard keeps a chart.
- App languages are en, de, fr, pl, nl, ro (`SUPPORTED_LOCALES`). Brix 1.5 ships catalogues for en, de, fr, pl; the app loads the per-family slices for de, fr and pl. nl and ro fall back to English Brix labels until Brix ships those catalogues (upstream issue).
- Theme: `noix` theme, mode from the existing setting (system / light / dark) through Brix's appearance handling, replacing `useTheme`.

## Approaches considered

1. **Screen-by-screen migration in place, no mocks** — fastest, but every layout decision is made in production code and redone after feedback.
2. **Mocks first (static data, real Brix components), then migrate screen by screen** — one extra step, but the layout is agreed before production code changes, and mock code (layout composition) is reused directly. **Chosen.**
3. **Rewrite the renderer from scratch next to the old one** — clean, but duplicates all data hooks and tests; too much parallel code.

## Layout

```
┌──────────────┬───────────────────────────────────────────────────────┐
│ Logo  S3 Mgr │  Breadcrumbs: account / bucket / prefix   [actions]   │
│ [Account  ▾] ├───────────────────────────────┬───────────────────────┤
│ ── Buckets ─ │  DataTable (windowed)         │  Detail panel (tabs)  │
│ ▸ media      │  ☐ Name        Size  Modified │  Details | Versions | │
│ ▾ backups    │  ☐ 📁 2026/     —    —        │  Permissions |        │
│   ▸ 2026/    │  ☐ 📄 db.sql   2 GB  …        │  Metadata | Retention │
│ ── Nav ───── │  (DropArea over the list)     │                       │
│ Dashboard    │                               │                       │
│ Files        │                               │                       │
│ Sync         │                               │                       │
│ Accounts     │                               │                       │
│ Settings     │                               │                       │
│ [TaskTray]   │                               │                       │
└──────────────┴───────────────────────────────┴───────────────────────┘
```

- **Shell:** `FrameSidebar`. Sidebar top: logo, account switcher. Middle: `TreeNav` of the selected account's buckets and their prefixes (children loaded on open). Below: section nav (Dashboard, Files, Sync, Accounts, Settings). Bottom: `TaskTray` for running transfers and syncs, opening a `TaskList`.
- **Files:** `FrameListDetail`. Header: `Breadcrumbs` (crumbs are drop targets) plus actions (Upload, New folder, Upload link, Refresh, Bucket settings). List: `DataTable` with `virtual`, `onEndReached`, multi-select, row actions and context menu, drag rows onto folder rows / crumbs / tree to move. `DropArea` over the list for desktop files and folders. Detail: tabs instead of today's dialogs — Details (incl. visibility, copy URL, download), Versions, Permissions, Metadata (`RepeatableRows`), Retention & legal hold.
- **Bucket settings:** one page per bucket (from the header action or the tree's row menu) with tabs CORS (form / JSON `CodeEditor`), Versioning, Object Lock. Replaces the three top-level nav items.
- **Dashboard:** `StatTile` row (accounts, buckets, providers) and a per-account `DataTable`/card list with bucket counts; rows open Files.
- **Sync:** `Tabs` Bucket → Bucket / Local ↔ Bucket; endpoint pickers; preview summary; running sync shows a `ProgressBar` and also appears in the `TaskTray`.
- **Accounts:** `DataTable` of accounts with row actions (edit, export, remove); add/edit in a `Dialog` with `FormField`s; import/export dialogs.
- **Settings:** `Settings` layout: appearance (`AppearancePicker`), language, default link expiry, updates (`UpdateNotice`), about, licenses (`DataTable` with filter).
- **Feedback:** `ConfirmDialog` for destructive actions, toasts via the Brix toast store, `EmptyState` for empty screens.

## Backend additions (decided 2026-12-20)

The task list and multi-select need three transfer capabilities the main process lacks today:

- **Bulk download:** download several selected objects (and folders, recursively) into one folder chosen once in a folder dialog, instead of one save dialog per file.
- **Download progress:** downloads report bytes transferred, like uploads do.
- **Cancel:** each upload and download carries a task id and can be cancelled (multipart uploads are aborted, partial downloads removed). Sync cancel is addressed by run id instead of "whatever runs".

Bulk delete and bulk move use the existing channels in a loop.

## Decided

- Mocks first, then migration screen by screen (approach 2).
- Bucket settings move from top-level nav into a per-bucket page.
- Object dialogs (metadata, permissions, versions) become tabs of the detail panel.
- Tauri later, as its own project.

## Builder's calls (made during design review, open to correction)

- **Dependency baseline:** the work builds on the `chore/deps-update` state including TypeScript 6.0 (Brix 1.5 admits TypeScript 5–7; TypeScript 7 waits for typescript-eslint, which caps at `<6.1`).
- **Branching:** mocks and migration live on a long-lived `feat/brix-gui` branch. One PR per screen goes into that branch, and the branch merges into `main` only when every screen is migrated, so no release is half-migrated. Old components are deleted in the PR that replaces them. Fixes on `main` are merged into the branch regularly.
- **Brix gaps:** where Brix has no exact fit, the app composes Brix primitives (e.g. the update flow in Settings = `Callout` + `Button` + `ProgressBar`, not `UpdateNotice`, which is a "reload the page" banner). Composition is allowed; restyling with own utilities or patching Brix is not. Real gaps go upstream as issues.
- **Sorting with scroll loading:** name order is the server's order and streams page by page. Sorting by size or last modified loads the rest of the prefix first, with the table's progress row showing while it loads, and then sorts everything. This keeps the sort correct instead of sorting only the loaded pages.
- **Appearance storage:** the settings DB stays the source of truth for light/dark/system. `AppearancePicker` is used controlled (mode only); theme is fixed to `noix` and density is not offered. The last mode is mirrored to `localStorage` and applied before React mounts to avoid a wrong-theme flash.

## Left to the builder

- Exact component choice within Brix where several fit (e.g. `Tabs` vs `SegmentedChoice` in the detail panel).
- Mock data set and file layout of the mocks.
- Order of screen migration after sign-off (suggested: shell → files → detail panel → bucket settings → sync → accounts → dashboard → settings).

## Tauri (for the record)

Worth doing after this redesign: ~2.5k lines of main-process code (`src/main`) move to Rust (`aws-sdk-s3`, `rusqlite`, `keyring`, `tauri-plugin-updater`); the renderer only talks through the preload API, so it carries over. Gains: much smaller installer and memory use. Risks: WebKit webviews on macOS/Linux (test Brix there), Windows installer change (Squirrel → NSIS/MSI) needs a bridge release. Running the AWS SDK in the webview instead is ruled out by S3 CORS.
