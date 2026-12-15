# Architecture

## Processes

```
┌──────────────────────────────┐      contextBridge       ┌──────────────────────────────┐
│ Renderer (sandboxed Chromium)│ ◄──── window.notely ────► │ Preload (sandbox: true)      │
│ React 19 · HashRouter        │                           │ validates input, maps every  │
│ Zustand stores · shadcn/ui   │                           │ method to one IPC channel    │
└──────────────────────────────┘                           └──────────────┬───────────────┘
                                                                          │ ipcRenderer.invoke / on
                                                                          ▼
                                                           ┌──────────────────────────────┐
                                                           │ Main (Node)                  │
                                                           │ ipc/register → services      │
                                                           │ SQLite (better-sqlite3+Drizzle)│
                                                           │ settings.json · filesystem   │
                                                           │ window · security · logger   │
                                                           └──────────────────────────────┘
```

### Main process (`src/main`)

- `index.ts` — lifecycle: single-instance lock, data root resolution, settings load, database open + migrations, IPC registration, window creation, clean shutdown.
- `database/` — `client.ts` (open, pragmas, seed defaults), `migrator.ts` (bundled SQL migrations), `schemas/` (Drizzle tables), `migrations/` (generated SQL + journal).
- `services/settings` — `SettingsService`: validated load, atomic writes, corrupt-file quarantine, subscriptions.
- `services/storage` — data root resolution, directory layout, traversal guard, usage measurement.
- `security/` — `sender.ts` (trusted-sender check), `window-security.ts` (navigation, window.open, permissions, webview, devtools).
- `ipc/` — `create-handler.ts` (validation + envelope), `register.ts` (channel implementations).
- `window/` — frameless window with native title-bar overlay, theme-synced frame colors, persisted bounds.
- `repositories/` — Drizzle queries for projects, folders, notes, versions and the `notes_fts` index.
- `services/projects` — `ProjectService`: CRUD, directory structure, logo, trash on delete.
- `services/notes` — `NotePaths` (path resolution + traversal guard), `FolderService` (directories), `NoteService` (Markdown files, rename/move with link rewriting, read/save with conflict detection, trash/restore/purge, search), `NoteHistoryService` (snapshots in `history/`), `NoteWatcher` (chokidar, external change events).
- `services/search` — `SearchService` (FTS5 + LIKE with escaping; never touches the vault).
- `services/backup` — `BackupService` (zip via adm-zip, SQLite snapshot, schedule, retention, staged restore) and `applyPendingRestore` (runs in `bootstrap` before the database opens).
- `services/templates` — built-in localized templates and user Markdown templates with placeholder rendering.
- `services/storage/relocate-data.ts` — copies the data root and writes `data-location.json`.
- `window/tray.ts` — system tray (created only while close-to-tray is enabled).
- `window/timer-notifier.ts` — Windows notifications when quick task timers run out (texts in `timer-notices.ts`); called from the `tasks:expire-timers` handler when `general.timerNotifications` is on.
- `services/vault` — `vault-crypto.ts` (Argon2id via hash-wasm, AES-256-GCM seal/open, wipe), `VaultService` (keyring, records, PIN, throttling, auto-lock, backup) and `ClipboardGuard`; Electron `safeStorage`, `clipboard` and `powerMonitor` are injected from `index.ts` so the service is unit-testable.
- `services/bookmarks` — `metadata-fetcher.ts` (SSRF-safe fetch with manual redirects, Cheerio parsing, favicon download) and `BookmarkService` (normalisation, duplicates, categories, favicon cache) over `BookmarkRepository`.
- `services/tasks` — `TaskService` (CRUD, toggling with `completed_at`, per-day ordering, move pending, carry-over of unfinished past tasks to today, clear completed, summaries, day history) over `TaskRepository`.
- `services/conversion` — `Pandoc` (execFile wrapper + detection), `html-sanitizer`, `ConversionService` (import/export), `pdf-export` (hidden window `printToPDF`).
- `services/assets` + `security/asset-protocol.ts` — image storage and the `notely-asset://` protocol that serves only files inside a project directory, plus `notely-asset://media/<sourceId>/…` previews (images, videos, PDFs) from linked media folders and `notely-asset://attachments/<taskId>/<file>` task images (resolved and re-validated by `MediaService`).
- `services/media` — `MediaService` over `MediaRepository`: folders/files anywhere on disk linked to a project (absolute path only), on-demand scan with limits, extension classification (`shared/utils/media.ts`), and `resolveFile` which turns `{ sourceId, relativePath }` back into an absolute path only when it stays inside the source.
- `services/tags` — `TagService` over `TagRepository`: the shared tag list, `entity_tags` for tasks/projects/bookmarks (vault records keep their tag ids inside the encrypted meta), usage counts and a startup sweep of rows whose item is gone.
- `services/tasks/task-attachment-service.ts` — task images: magic-byte check, files in `attachments/tasks/<taskId>/`, rows in `task_attachments`, copy on duplicate, removal with the task. `TaskService` receives attachment counts, tag lookups and delete/duplicate hooks through `TaskExtras`, so it stays independent.
- `services/mcp` — local MCP endpoint for AI agents (see `docs/MCP.md`): named-pipe server, HMAC challenge–response (`mcp-auth.ts`), JSON-RPC (`mcp-protocol.ts`) and tools over the existing services (`mcp-tools.ts`); the stdio bridge for MCP clients is `resources/mcp/notely-mcp.cjs`.
- `security/byte-range.ts` and `security/asset-cors.ts` — byte ranges and the app-origin-only CORS answer for videos and PDFs served by `notely-asset://media/…`.
- `ipc/handlers/*` — channel implementations per domain; `ipc/register.ts` wires them.
- `utils/` — atomic file helpers, hashing, safe file names, file logger.

### Preload (`src/preload`)

Runs with `sandbox: true`. Exposes `window.notely` with namespaced methods (`app`, `window`, `settings`, `shell`, `storage`, `system`). Every method maps to exactly one channel from `ipcContracts`; inputs are validated with Zod before being sent; results arrive as `IpcResult<T>` and are unwrapped into a `NotelyIpcError` on failure. Event subscriptions are limited to `ipcEvents`.

### Renderer (`src/renderer/src`)

- `main.tsx` loads settings through the bridge before the first paint (no theme flash), then renders `App`.
- `routes/router.tsx` — `createHashRouter`, works from `file://` in the packaged app.
- `layouts/app-layout.tsx` — `SidebarProvider` + `AppSidebar` + `TitleBar` + `Outlet`, command palette and global dialogs.
- `stores/` — `settings-store` (mirror of settings.json with optimistic updates), `ui-store` (transient UI), `vault-store` (lock state only), `demo-store` (Phase 1 demo data).
- `modules/<feature>/` — one folder per sidebar module.
- `lib/notely-api.ts` — access to the bridge with an in-memory fallback for plain-browser previews.
- `modules/onboarding/` — first-run guided tour (`AppTour`, steps in `tour-steps.ts`, geometry in `lib/tour-placement.ts`); targets are marked with `data-tour` attributes; opened by `ui-store.tourOpen`.
- `i18n/` — flat message dictionaries (`en.ts` is the key source of truth, `pt-BR.ts` must cover every key), pure `translate()` and the `useT()` / `useLocale()` hooks bound to `settings.general.language`. Dates use `Intl` with the active locale.

### Shared (`src/shared`)

Pure TypeScript used by all three processes: constants, Zod schemas (settings), IPC contracts, URL/password/theme utilities. No Electron, no DOM, no Node APIs.

## IPC contract

Defined once in `src/shared/ipc/contracts.ts`:

| Channel                                                                                                                                                                                                                | Input                                                                                    | Output                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `app:get-info`                                                                                                                                                                                                         | —                                                                                        | app/version/runtime/paths/database info                                                                    |
| `window:minimize` / `window:close`                                                                                                                                                                                     | —                                                                                        | void                                                                                                       |
| `window:toggle-maximize` / `window:get-state`                                                                                                                                                                          | —                                                                                        | `{ isMaximized, isFullScreen, isFocused }`                                                                 |
| `settings:get` / `settings:reset`                                                                                                                                                                                      | —                                                                                        | `AppSettings`                                                                                              |
| `settings:update`                                                                                                                                                                                                      | `SettingsPatch` (deep partial)                                                           | `AppSettings`                                                                                              |
| `shell:open-external`                                                                                                                                                                                                  | URL (http/https/mailto only)                                                             | void                                                                                                       |
| `shell:open-location`                                                                                                                                                                                                  | `'dataRoot' \| 'logs' \| 'backups'`                                                      | void                                                                                                       |
| `storage:get-usage`                                                                                                                                                                                                    | —                                                                                        | bytes/files per data directory                                                                             |
| `shell:open-project-folder`                                                                                                                                                                                            | `{ projectId }`                                                                          | void                                                                                                       |
| `projects:*` (list/get/create/update/delete/pick-logo/remove-logo)                                                                                                                                                     | Zod inputs in `shared/schemas/projects.ts`                                               | `Project` with note/folder counts                                                                          |
| `notes:tree`, `notes:list-deleted`                                                                                                                                                                                     | `{ projectId }`                                                                          | folders + notes                                                                                            |
| `folders:*` (create/rename/delete)                                                                                                                                                                                     | `shared/schemas/notes.ts`                                                                | `Folder` / void                                                                                            |
| `notes:*` (create/update/duplicate/delete/restore/purge/reorder)                                                                                                                                                       | `shared/schemas/notes.ts`                                                                | `Note` / void                                                                                              |
| `notes:read` / `notes:save`                                                                                                                                                                                            | id / content + base hash + reason + force                                                | content + hash, or `saved` / `conflict`                                                                    |
| `notes:search`, `notes:versions`, `notes:version-read`, `notes:version-restore`                                                                                                                                        | project + query / `{ id }`                                                               | FTS hits / versions / content / save result                                                                |
| `tasks:list/create/update/toggle/delete/duplicate/reorder/reschedule/carry-over/clear-completed/summary/days/calendar/timer/expire-timers`                                                                             | Zod inputs in `shared/schemas/tasks.ts`                                                  | `Task` rows, counts, summary, days with tasks                                                              |
| `search:global`                                                                                                                                                                                                        | `shared/schemas/search.ts`                                                               | notes (FTS5 snippets), projects, tasks, bookmarks                                                          |
| `backup:overview/create/restore/cancel-restore/choose-location/reset-location/open-folder`, `storage:change-data-directory`, `app:relaunch` + event `app:command`                                                      | `shared/schemas/backup.ts`                                                               | backup list, staged restore manifest, new data root                                                        |
| `templates:list/save/delete/apply`                                                                                                                                                                                     | `shared/schemas/templates.ts`                                                            | templates, created `Note`                                                                                  |
| `vault:status/unlock/unlock-pin/lock/activity/change-password/pin-enable/pin-disable/list/list-index/create/update/delete/reveal/copy/copy-text/export-backup/pick-backup/import-backup` + event `vault:state-changed` | Zod inputs in `shared/schemas/vault.ts`                                                  | status, typed attempt results, summaries without secrets, one secret per `reveal`                          |
| `bookmarks:list/check-duplicate/create/update/refresh/delete/reorder`, `categories:list/create/update/delete`                                                                                                          | Zod inputs in `shared/schemas/bookmarks.ts`                                              | `Bookmark` (with `faviconUrl`), metadata result, `Category` with counts                                    |
| `media:list-sources/add-source/update-source/remove-source/scan/open-file/reveal-file/open-source/rename-files`                                                                                                        | Zod inputs in `shared/schemas/media.ts` (`add-source` opens a native folder/file dialog) | `MediaSource` rows with `exists`, scan result (files with group, size, mtime, thumbnail flag, `truncated`) |
| `assets:save`, `assets:resolve`                                                                                                                                                                                        | image bytes (base64) / Markdown src                                                      | note-relative path + display URL                                                                           |
| `documents:status/import/export`                                                                                                                                                                                       | — / project + folder / note + format                                                     | Pandoc status / imported notes + warnings / output path                                                    |

| `speech:model-status`, `speech:transcribe` + event `speech:model-progress` | none / `{ audio: Float32Array (16 kHz mono), sampleRate, language }` | model status / `{ text, durationSeconds, error }`; transcription runs locally with ONNX Runtime in main |

Events (main → renderer): `window:state-changed`, `system:theme-changed`, `notes:external-change`, `vault:state-changed`, `speech:model-progress`.

Every handler is wrapped by `createIpcHandler`, which (1) verifies the sender is the main frame of a window we created, loaded from the dev server or from `out/renderer/index.html`; (2) validates the input; (3) runs the implementation; (4) validates the output; (5) returns `{ ok: true, data }` or `{ ok: false, error: { code, message, details? } }` without stack traces.

## Key decisions

- **HashRouter** instead of BrowserRouter so routing works from `file://`.
- **Settings in JSON, not SQLite**, so preferences survive database problems and can be read before the database opens. The `settings` table holds internal state only.
- **Migrations bundled into the main bundle** (`import.meta.glob` of the drizzle-kit output) so the packaged app never has to locate a folder at runtime. Applied migrations are hashed and re-verified at startup.
- **better-sqlite3 13 N-API prebuilds**: no `electron-rebuild`, no Visual Studio Build Tools; `npmRebuild: false` in electron-builder and `**/*.node` unpacked from asar.
- **Base UI shadcn variants** (`render` prop composition) as dictated by the approved preset.
- **Sidebar shortcut removed**: shadcn's sidebar binds Ctrl+B, which the spec reserves for Bold; the sidebar toggles via the title-bar button, the command palette or Settings.
- **Frame colors** are derived from the preset's `--background` and applied to `titleBarOverlay`/`backgroundColor` so native caption buttons match the theme.
- **Notes are files**: the Markdown file is the source of truth; SQLite keeps metadata, hashes and the FTS index. Renames and moves are filesystem operations; deletes go to `trash/`.
- **Editor modes share one string**: Crepe and CodeMirror both read/write the Markdown text held by `NoteEditor`; the visual editor is remounted with the latest text when switching modes.
- **Images through a custom protocol** instead of `file://`, so the renderer can only read inside project directories.
