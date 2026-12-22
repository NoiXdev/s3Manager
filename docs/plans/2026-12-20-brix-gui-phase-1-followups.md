# Brix GUI — Phase 1 outcome and Phase 2 inputs

Phase 1 (`docs/plans/2026-12-20-brix-gui-phase-1.md`) is complete on `feat/brix-gui` (819a122..8a70cf6). This file keeps the decisions taken during execution and the items Phase 2 must carry, because the execution ledger was scratch.

## Decisions taken during Phase 1

| # | Decision | Why | Cost if wrong |
|---|----------|-----|---------------|
| R1 | Each view adds the Brix label families it draws (and their drawn families) to `brixLabels` | No English fallbacks in translated UIs | English text in de/fr/pl, caught in review |
| R2 | `react-aria`, `react-stately`, `@internationalized/date` installed for the retention date picker | Brix date picker peers | None |
| R3 | `DownloadProgress` has optional `filesDone`/`filesTotal` (bulk only) | One progress channel | Small type refactor |
| R4 | IPC `taskId` required; old renderer callers pass `crypto.randomUUID()` | Old UI keeps compiling | Trivial |
| R5 | `BrixProviders` mounted by the mock harness now, by `App` in Phase 2 | Plan did not wire App in Phase 1 | One-line mount |
| R6 | Files view lays out table + detail in a plain two-column grid instead of `FrameListDetail` (caps the list at 480px) until Brix ships an inspector frame (NoiXdev/noix-brix#159) | Wide table needs the space | Swap to the Brix frame later |
| R7 | Object detail keeps per-version download and grant display names | Spec: all current features kept | Two props |
| R8 | Retention tab stays with an inert "not enabled" note when Object Lock is off (Brix Tabs has no per-item disabled) | No retention controls without Object Lock | None |
| R9 | All six app locales (en, de, fr, pl, nl, ro), not three; parity test added; Brix pl slices loaded, nl/ro fall back to English (NoiXdev/noix-brix#160) | `SUPPORTED_LOCALES` | None |
| R10 | Sync preview shows the planned operations with translated reasons | Feature kept | One prop |
| R11 | Account import/export dialog views built (plan had only callbacks) | Spec lists them | Two small views |
| R12 | Settings keeps all languages, account count, release-page link, installer-only install button, separate check/install failure messages | Feature kept | A few props |
| R13 | Downloads write to `.<name>.<id>.part` and rename on success; failure/cancel removes only the `.part` | Cancel must never delete a user's file | Extra rename per file |
| R14 | Bulk download takes `conflict: 'skip' \| 'overwrite' \| 'keepBoth'` and returns `conflicts`; in-run collisions (case, NFC/NFD) follow the same policy | No silent overwrite | One arg |
| R15 | Views for create bucket, new folder/rename, move, upload link, Files delete confirm, shell quick add/create bucket/copyright (plan missed them) | Feature kept; confirm destructive actions | A few small views |
| R16 | Typed tree drop (`onTreeMove`, `onTreeDropFiles`), drops only into the current bucket and never into a dragged folder's own subtree | Safe phase-2 contract | None |

## Must be done in Phase 2 (before `feat/brix-gui` merges into `main`)

- Files: parent clears the selection when the prefix changes; define and label select-all when only some pages are loaded.
- Object detail: pass `grants`/`metadata`/`retention` as stable references (drafts reset on new references); fix the clipped "Retention" tab label and the truncating versions size column (worse in de/fr).
- Bucket settings: CORS max-age input must not wipe partial input; add JSON→form and round-trip tests.
- Sync: disable (or ignore) tab switches while a run is active.
- Uploads: map result code `Cancelled` to a cancelled task state, not an error; refresh the listing after a cancel (a single PutObject may still commit) and comment why.
- Downloads: the renderer must handle `total: null` (no percentage); the bulk download flow asks the conflict policy (R14) before choosing the folder; set the `.part` path only after its exclusive open succeeds.
- Tasks: the tray shows `filesDone/filesTotal`; cancel routes `sync` tasks to `cancelSync({ runId })` and others to `transferCancel({ taskId })`.
- pl/nl/ro: native-speaker pass over the new strings.
- Delete the replaced old components screen by screen (`src/renderer/components/**`), adapting their tests to the views.

## Can wait

Mock-only polish; cosmetic test fragility (`getByText('3')`, timing-sensitive cancel tests); leftover `.part` after a crash; marker-vs-file target collisions reported as failures; symlinks inside a user-picked folder are followed (same as `cp`); empty licence list message; "Version  available" without a version; empty import preview message; duplicate grants allowed; CORS rule cards keyed by index; Clear all enabled with no rules.
