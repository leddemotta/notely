# Roadmap

Persistent development checklist. An item is ticked only when implemented **and** tested.

## Phase 1 — Foundation ✅ (2026-11-29)

- [x] Initialize Electron + React + Vite + TypeScript (electron-vite 6, Electron 45, React 19, TS 5.9 strict).
- [x] Configure pnpm (pnpm 12, `allowBuilds`, `install-electron` postinstall).
- [x] Configure application metadata (name, productName, author, version, appId, NSIS target).
- [x] Install and configure shadcn/ui (36 components, Base UI style).
- [x] Apply approved preset `b2zAY8NLPO` (tokens, fonts, radius, pointer; Lucide instead of Remix icons — see DESIGN-SYSTEM.md).
- [x] Configure Tailwind CSS 4 (`@tailwindcss/vite`).
- [x] Configure React Router 8 (HashRouter, nested routes, error element).
- [x] Configure Zustand (settings, ui, vault, demo stores).
- [x] Implement application layout (sidebar + inset + scrollable pages, resizable panels in project notes).
- [x] Implement sidebar (navigation, favourites, footer: Settings, theme, vault status, version; icon-collapse persisted).
- [x] Implement custom title bar (frameless window + native Windows caption buttons, drag regions, breadcrumb, search button).
- [x] Implement theme management (light/dark/system, persisted, no flash, frame colors synced, system changes followed).
- [x] Configure SQLite (better-sqlite3 13 prebuilds, WAL, foreign keys, FTS5 available).
- [x] Configure Drizzle ORM (12 tables, relations, indexes).
- [x] Configure migrations (drizzle-kit generate → bundled migrator with hash verification).
- [x] Configure secure IPC (typed contracts, Zod both sides, sender verification, sandboxed preload, CSP, navigation guards).
- [x] Validate Windows development build (`electron-vite build` + Playwright e2e against `out/`).

Extras delivered in Phase 1: settings service with atomic writes, demo pages for all modules with loading/empty/error/confirmation states, command palette, global shortcuts, secure password generator, storage usage view, English/Portuguese interface, Daily Tasks drag-and-drop + inline editing + priority/project pickers (demo data), documentation set.

## Phase 2 — Projects and Notes ✅ (2026-11-29)

- [x] Implement project management (IPC + repositories, replace demo store).
- [x] Implement local directory structure (`projects/{id}/…`, trash for deleted projects).
- [x] Implement folder management.
- [x] Implement note management (Markdown files as source of truth).
- [x] Integrate Milkdown Crepe.
- [x] Integrate CodeMirror.
- [x] Implement Markdown formatting (validated matrix in MARKDOWN-EDITOR.md; alignment, TOC, `[[links]]`, Mermaid rendering deferred).
- [x] Implement editor toolbar.
- [x] Implement slash commands (Crepe slash menu + Create task).
- [x] Implement autosave.
- [x] Implement note version history.
- [x] Implement document import (Pandoc; sanitized HTML).
- [x] Implement document export (Pandoc; `reference.docx`; PDF via Chromium).
- [x] Test Markdown and DOCX compatibility (round-trip corpus).

Deferred to later phases: text alignment extension, internal note links and table of contents (Phase 6 with search/templates), Mermaid live rendering, image resize handles.

## Phase 3 — Daily Tasks ✅ (2026-11-29)

- [x] Implement task management (IPC-backed).
- [x] Implement interactive checklists.
- [x] Implement project relationships.
- [x] Implement task filtering.
- [x] Implement drag and drop (dnd-kit) with the order persisted per day.
- [x] Implement daily progress and history (day navigation, history menu, overdue counter).
- [x] Implement creation of tasks from notes (note reference + open-note link).

## Phase 4 — Bookmarks ✅ (2026-11-29)

- [x] Implement bookmark management.
- [x] Implement categories.
- [x] Implement automatic metadata retrieval (fetch + Cheerio, SSRF/size/timeout guards).
- [x] Implement favicon caching.
- [x] Implement list and grid views (IPC-backed).
- [x] Implement project relationships.

## Phase 5 — Security Vault ✅ (2026-11-29)

- [x] Implement encryption architecture (AES-256-GCM, Argon2id, DEK/KEK, safeStorage layer).
- [x] Implement master password (creation, unlock with throttling, change by re-wrapping the DEK).
- [x] Implement secure key management (DEK only in main-process memory, zeroed on lock).
- [x] Implement API Keys.
- [x] Implement Password Manager.
- [x] Implement password generator UI binding ("Use password" inside the form, copy with auto-clear).
- [x] Implement secure PIN unlock (PIN-derived key + Windows DPAPI, disabled after 5 failures).
- [x] Implement automatic locking (inactivity, Windows lock, suspend, minimize, Ctrl+Shift+L).
- [x] Implement clipboard protection (cleared after the timeout only if unchanged; cleared on lock).
- [x] Implement encrypted backup (export / restore `.notelyvault`).
- [x] Perform security tests (unit: crypto, throttling, PIN, no plaintext on disk; e2e: vault flow).

## Phase 6 — Productivity and Settings ✅ (2026-11-29)

- [x] Implement global search (FTS5 for notes, plus projects, tasks and bookmarks; the vault is never searched).
- [x] Implement command palette actions for every module (create, navigate, vault, theme, backup, data folder, templates) with live search results.
- [x] Implement application settings (start with Windows, system tray, data directory change).
- [x] Translate new module strings (en + pt-BR).
- [x] Implement keyboard shortcut customization (record, conflict/reserved checks, reset).
- [x] Implement system tray (open, new task, lock vault, quit; close-to-tray).
- [x] Implement backup and restore (zip with SQLite snapshot, automatic schedule + retention, staged restore with safety backup).
- [x] Implement note templates (5 localized built-ins, user templates, placeholders, save note as template).

## Phase 7 — Finalization ✅ (2026-11-29)

- [x] Review UI consistency (leftover "demo" and "arrives in Phase N" texts removed; snippets render as plain text).
- [x] Review accessibility (axe-core WCAG 2.1 A/AA audit of every main screen in light and dark themes, now part of the e2e suite; contrast token, labels and ARIA fixed).
- [x] Review performance (notes workspace lazy-loaded: initial bundle 6.3 MB → 2.5 MB; timings in TESTING.md).
- [x] Review security (independent review; 10 findings fixed or mitigated, see SECURITY.md).
- [x] Perform integration tests (129 unit/integration tests against real SQLite, file system and crypto).
- [x] Perform end-to-end tests (13 Playwright tests on the built app, including accessibility).
- [x] Validate native dependencies (better-sqlite3 N-API prebuild loads in the packaged app; asar unpack of `*.node`).
- [x] Configure Electron Builder (NSIS, hardening fuses, icons; code signing skipped: no certificate).
- [x] Generate Windows installer (`release/notely-1.0.0-setup.exe`).
- [x] Validate installation (silent install, packaged smoke check renders the UI, uninstall keeps user data).
- [x] Validate application updates and data preservation (0.6.0 installed with real data, upgraded in place to 1.0.0, data and migrations intact).
- [x] Create project documentation (third-party licences list in `docs/THIRD-PARTY-LICENSES.md`, shipped in `resources/`).

## Phase 21 — Faster media viewer, media renames from the viewer and from agents, expand/collapse all folders ✅ (2026-12-27, v1.22.0)

- [x] Media thumbnails made by Windows (`nativeImage.createThumbnailFromPath`, `notely-asset://media/…?thumb=128|256|512`) for images and videos instead of decoding whole files in the grid; an image without a Windows thumbnail is served as it is, a video falls back to its first frame.
- [x] Media viewer: the images before and after the one shown are mounted and decoded ahead, spinner while loading, message when a file cannot be shown; viewer state outside the grid component and followed by file path (arrow clicks no longer render the grid; rescans and renames keep the file open).
- [x] Rename the file being viewed from the viewer (button and F2, nested dialog).
- [x] AI agents: `list_media` and `rename_media` (in place, extension kept, no overwrite, no absolute paths), `data:changed` scope `media`, Media group in Settings › AI agents.
- [x] Notes sidebar: one button expands or collapses every folder.
- [x] Unit test (MCP media tools) and e2e tests (thumbnails, preloading, quick clicks, rename in the viewer, expand/collapse).

## Phase 20 — ChatGPT / Codex for AI agents, notes tree drag and drop, selectable text, videos in notes ✅ (2026-12-23, v1.21.0)

- [x] Settings › AI agents: one line tab per family of apps (Claude, Antigravity, ChatGPT / Codex, with their marks) instead of one long list; the tools agents can call in an accordion grouped by area (`mcp:list-tools`, English and Portuguese descriptions).
- [x] OpenAI Codex (CLI, IDE extension and the ChatGPT desktop app's Codex): `codex mcp add` command, `[mcp_servers.notely]` TOML block (STDIO through the existing bridge, same token and tools), and **Configure automatically** for `%USERPROFILE%\.codex\config.toml` (or `CODEX_HOME`): backup first, only Notely's tables change, verified by parsing (`smol-toml`) before and after; status of the entry (`mcp:codex-status`, `mcp:codex-configure`).
- [x] Connection test (`mcp:test-connection`): starts the bridge with Node like a client and asks for the tools, with the current token or the one in config.toml; connected apps shown per tab from the name they send in `initialize` (never guessed).
- [x] ChatGPT on the web: explained as a separate, manual method through OpenAI's Secure MCP Tunnel (`tunnel-client` running the bridge over STDIO, outbound only); Notely generates the commands for a tunnel ID, never opens a port, never asks for an OpenAI key and shows ChatGPT as connected only while a session is really open.
- [x] Notes sidebar: drag notes onto folders (in every sort order) and folders onto folders or the top-level strip; Move to on folders; `folders:move` moves the directory and rewrites links that point out of the moved folder. F2 renames the row clicked last (or the open note).
- [x] Media viewer: larger previous/next arrows outside the left and right edges (the header arrows were removed).
- [x] Text is selectable and copyable everywhere (only buttons, tabs, menu items and drag handles stay unselectable), plus a native Copy / Cut / Paste / Select all menu with spelling suggestions where Notely shows no menu of its own.
- [x] Unit tests (`mcp-openai.test.ts`, folder moves in `note-service.test.ts`) and e2e tests (`agents-notes-tree.spec.ts`).
- [x] AI agents: up to 32 connections (was 8); an agent past the limit is told so ("busy") and reconnects by itself; the connection test reports it. New tool `rename_folder`.
- [x] Videos in notes: video files (picked, dropped or pasted; copied into `assets/`, or used in place from a linked media folder) and YouTube / Vimeo links, written as `![title](target)`; `notely_video` block with a player or a click-to-load card; `frame-src` limited to the two privacy-enhanced players; exports write links instead (`note-video.test.ts`, `note-video-assets.test.ts`, round-trip and e2e tests).

## Phase 19 — Copy notes as Markdown, note order, media shortcuts ✅ (2026-12-23, v1.20.0)

- [x] Copy a note as Markdown from the note header, its ⋯ menu and the sidebar's right-click menu (saved file, read through `notes:read`).
- [x] Notes sidebar sort menu (`general.noteSort`: manual, title A–Z/Z–A, last edited, newest; pinned first, `shared/utils/note-sort.ts`); manual order by drag and drop within a folder or Move up/down, saved with the existing `notes:reorder`.
- [x] Media tab back-to-top button (`components/shared/scroll-to-top-button.tsx`) and Copy path in the media viewer.
- [x] English and Portuguese; unit tests (`note-sort.test.ts`) and e2e tests (`notes-media-extras.spec.ts`).

## Phase 18 — Copy titles, editor zoom, media folders ✅ (2026-12-21, v1.19.0)

- [x] Copy a task title from its card and its menus; text of the task view (title, chips, tags) and titles of the project Tasks tab selectable. Dragging over a card still moves it.
- [x] Note editor zoom (50–200%) from the status bar, the keyboard and Ctrl+wheel, saved in `editor.zoom`; the window's own zoom is left alone (`shared/utils/editor-zoom.ts`, `hooks/use-editor-zoom.ts`).
- [x] Media tab folder navigation: all folders by default, one linked folder, its sub-folders with counts and a path to go back (`media-folder-nav.tsx`, helpers in `shared/utils/media.ts`).
- [x] English and Portuguese; unit tests (zoom steps and keys, folder helpers) and e2e tests (`copy-zoom-folders.spec.ts`).

## Phase 17 — Task moods, linking several media folders ✅ (2026-12-16, v1.18.0)

- [x] Task mood: 🤩 exciting, 😒 boring or 🫤 stuck (waiting on someone or something else), from the card menus (Mood), the task field, the edit dialog and AI agents (`mood` on `create_task`/`update_task`). Column order whatever the sort: exciting first (above quick tasks), then regular tasks (quick, then by priority), then boring, then stuck last; inside each group the chosen order stays (`shared/utils/task-order.ts`, column `tasks.mood`, migration `0006_dashing_prodigy`). The emoji sits on the bottom-right corner of the card's project mark and shows in the task view and the project Tasks tab.
- [x] Media tab: linking several folders made visible (“Link folders”, a dashed “Link folders” chip after the linked ones, a hint about Ctrl+click in the picker). It was already possible.
- [x] English and Portuguese; unit tests (order rules, service placement, MCP mood) and an e2e test (exciting to the top, stuck to the bottom, clearing).

## Phase 16 — Polish after Phase 15 ✅ (2026-12-15, v1.16.1 and v1.17.0)

- [x] Refresh button on Daily Tasks; semibold task titles; visible task field border in the light theme.
- [x] Add to Google Calendar with a day and time range (or all day) and the local time zone.
- [x] Antigravity MCP setup (`agy mcp add` command and `mcp_config.json` block); Claude Code command fixed (name before `--env`).
- [x] Floating layers never part of the window drag region (media viewer close button); the blue frame moves the window.
- [x] MCP tags (`list_tags`, `create_tag`, `tags` on `create_task`/`update_task`); the bridge survives Notely restarts and reconnects.
- [x] Task view chips at the top of the content; first image as a thumbnail on task cards.
- [x] Unit tests (calendar time ranges, agy command, MCP tags, card covers) and e2e tests (refresh, Google Calendar range, viewer outside the drag region).

## Phase 15 — Tags, task images, media previews, MCP for AI agents ✅ (2026-12-15)

- [x] Updates: the automatic check runs right after startup (3 s instead of 15 s) and an available or downloaded update stays as a toast until dismissed; an update found before the window subscribed is shown too. Downloading still needs a click.
- [x] The project name on a task card and in the View task dialog opens the project.
- [x] Clear formatting removes only the marks of the selected text; headings, lists and quotes are reset only with nothing selected or whole blocks selected.
- [x] Dictation on every quick note card (append to the note), besides the edit dialog and the composer.
- [x] "Add to Google Calendar" in the task menus: an all-day event template link opened in the browser (no Google API, no sign-in; `shared/utils/google-calendar.ts`).
- [x] Media tab: first-frame video and first-page PDF thumbnails (loaded when the tile is near the viewport) and an in-app viewer for images, videos (native player) and PDFs (pdf.js, every page, zoom); click previews, double-click still opens the default app. The asset protocol serves playable videos and PDFs of linked sources with byte ranges (`media.resolvePreviewPath`, `security/byte-range.ts`); `connect-src` allows `notely-asset:` for pdf.js.
- [x] Task images: paste (Ctrl+V), drop or pick images in the task edit dialog; stored in `attachments/tasks/<taskId>/` (backed up), checked by magic bytes, served by `notely-asset://attachments/…`; shown in the View task dialog with a viewer and as a counter on the card; copied with duplicated tasks and swept when tasks are deleted (table `task_attachments`, migration `0005_curious_unus`, `tasks:attachment-*`).
- [x] Tags: one shared list (`tags` table) on tasks, projects and bookmarks (`entity_tags`) and on passwords and API keys (inside the encrypted record and the DPAPI index, so filters work while the vault is locked); tag picker with search and create, chips on cards and rows, tag filters on the board, Projects, Bookmarks, Passwords and API keys (items with every selected tag), Settings › Tags to rename, recolour and delete (`tags:*`).
- [x] English and Portuguese; unit tests (tags, attachments, byte ranges, media previews, Google Calendar link) and an e2e test (tag created from the picker, pasted image on disk, card counter, tag filter, Settings › Tags, project link).

### MCP for AI agents

- [x] Local MCP endpoint (Windows named pipe, no network port), off by default, Settings › AI agents with status, masked token (copy / regenerate) and copy-ready setups for Claude Code and Claude Desktop (`settings.mcp.enabled`, `mcp:get-state`, `mcp:copy`, `mcp:regenerate-token`, event `mcp:state-changed`).
- [x] Token encrypted with DPAPI, HMAC challenge–response in both directions (the token never crosses the pipe), bundled stdio bridge `resources/mcp/notely-mcp.cjs` (Node built-ins only, shipped through `extraResources`).
- [x] Tools through the existing services: projects (list/get), tasks (list/create/update/complete/delete), notes (list/read/create/update with append), quick notes, bookmarks, search; vault, settings, backups and shell never exposed.
- [x] Open windows reload what an agent changed (`data:changed`, `quick-notes:changed`, note external-change prompt).
- [x] English and Portuguese; unit tests (token store, proofs, tools against real services, the real bridge over a test pipe, wrong token refused), e2e test (enable in Settings, copy the token, create a task through the bridge, the board shows it) and accessibility audit of the page; AGENTS.md exception, `docs/MCP.md`, SECURITY.md.

## Phase 14 — Floating quick note, dialog layout, voice language ✅ (2026-12-09)

- [x] Floating quick note window (independent BrowserWindow on the `/quick-note-window` route, pin to stay on top, remembered bounds), opened from the quick notes drawer and the tray; the drawer reloads when another window changes the quick notes.
- [x] Dialogs, alert dialogs and drawers: fixed header and footer with full-width separators, scrolling only in the content; larger titles; descriptions moved into the content in a smaller size; primary quick notes counter.
- [x] Voice notes language setting, independent of the interface language (`general.voiceLanguage`).
- [x] English and Portuguese; unit tests (voice language, quick note change notifications) and an e2e test (note written in the floating window shows up in the drawer).

## Phase 13 — Date picker and date format ✅ (2026-12-08)

- [x] Editor settings fixed: typed numbers, line height on paragraphs, live spellcheck in both editors.

- [x] Date picker with a month calendar, a typed field in the user's format and Today/Tomorrow shortcuts; replaces every native date input (task edit, API key expiration, task and column "Move to" menus).
- [x] Date format setting: automatic, presets or a custom token pattern with preview; applied to the dates shown across the app.
- [x] English and Portuguese; unit tests (`tests/unit/date-format.test.ts`) and an e2e test (format in Settings, typed and invalid dates in the picker).

## Phase 12 — Quick notes editing and vault, tour, notifications ✅ (2026-12-08)

- [x] Quick notes: edit button with a larger editor dialog (dictation, Ctrl+Enter saves), and the inline text shows it is editable (hover/focus background, hint).
- [x] Quick notes → vault: "Save to vault" (as an API key or a password) opens the vault form prefilled from the note (secret, login, website, name; the selected text wins as the secret), unlocking the vault first when needed; after saving, the secret is replaced in the note by a marker, with Undo. Extraction in `lib/credential-extract.ts`, unit tests.
- [x] Solid menus: dropdown, context and select menus no longer use a translucent background.
- [x] Dialogs scroll inside when their content is taller than the window (the task edit dialog's Save button stays reachable; long descriptions scroll in the field).
- [x] First-run guided tour (10 steps with a spotlight; new installs only, existing installs are marked as done; replay from Settings › General); `general.tourCompleted`.
- [x] Windows notification when a quick task's time runs out (click to open Notely; toggle in Settings › General, `general.timerNotifications`).
- [x] English and Portuguese; unit tests (extraction, tour placement, notification texts, settings upgrade) and e2e tests (tour, quick note edit, save to vault, tour accessibility).

## Phase 11 — Calendar, quick notes drawer, quick tasks ✅ (2026-12-06)

- [x] Calendar drawer (header icon) with a month calendar marking the days with tasks (dot: open tasks, or all done) and the upcoming and past days with their counts; picking a day opens it on the board. Replaces the History menu. `tasks:calendar` (counts per day, "To do" included), shadcn `calendar` (react-day-picker).
- [x] Quick notes open in a drawer over the board instead of splitting the screen; its width is changed by dragging the left edge (or with the arrow keys) and saved (`appearance.quickNotesWidth`, replaces `appearance.showQuickNotes`).
- [x] Board column counters on a primary background.
- [x] Quick tasks: 15/30/45/60 minutes from the task field or the card menu; they start in Doing with a red countdown (pause/resume, +1 minute), sit on top of every column above all priorities, and when the time runs out unfinished they go back to To do with low priority (`tasks:timer`, `tasks:expire-timers`, migration `0004_sharp_maddog`); unit and e2e tests, English and Portuguese.

## Phase 10 — Daily Tasks board ✅ (2026-12-05)

- [x] Daily Tasks as a three-column board: To do (the "To do" backlog of every project), Doing (the day's tasks, where new tasks land) and Done; cards move between columns by drag and drop or from their menu, and reorder inside Doing and Done in manual order.
- [x] Cards with the project logo (or a square in the project colour with its initial) on the left, title, description, project and priority; view (click or eye), edit (pencil), rename (double-click) and the ⋯ / right-click menu with the statuses inline; Done cards faded and struck through, no checkboxes.
- [x] New header: progress ring, day and summary; ⋯ "Day actions" (move pending to the next day, apply priority order, clear completed), History, Quick notes (with a count while hidden) and the day switcher.
- [x] Task adder with icon buttons for dictation and priority, then the filter row (search, project, new priority filter, sort); "Add to To do" at the foot of the To do column.
- [x] `tasks:list` accepts `status: 'todo'` (backlog of every project) and `tasks:create` accepts `status: 'todo'`; unit tests, rewritten e2e tests (menu, drag and drop, view/edit, backlog column), English and Portuguese.
- [x] Column ⋯ menus: To do and Doing move the cards they show to today, the next day, next week or a picked date (`tasks:reschedule`); Doing applies the priority order and Done clears the completed tasks; the header "Day actions" menu was removed. "To do" is now per day and carried over to today like "Doing"; unit and e2e tests.

## Phase 9 — Voice, locked lists, media tools ✅ (2026-12-04)

- [x] Offline voice-to-text with `@huggingface/transformers` + `onnx-community/whisper-base` in the main process (one-time model download into `<userData>/models/whisper`, progress events, audio processed in memory only), `VoiceRecorder` component in the note editor, Daily Tasks, task dialog and quick notes; audio-only `media` permission; unit tests (`tests/unit/speech.test.ts`).
- [x] Passwords and API keys listed while the vault is locked through a device-bound index (`vault/index.enc`, DPAPI), access data masked until the Unlock vault dialog; `vault:list-index`; unit and e2e tests.
- [x] Read-only "View task" dialog from the task menus and the truncated description.
- [x] Tasks placed by priority (high first) when created or re-prioritised, manual order kept inside a level.
- [x] Media tab: progressive rendering while scrolling, selection mode, bulk rename with base name + sequence number (`media:rename-files`, Windows name validation, no overwrites), single-file rename.
- [x] Favourite project logos cover their tile.

## Phase 8 — Project media ✅ (2026-12-01)

- [x] Link folders and single files from anywhere on the local disk to a project (`media_sources` table, migration `0002_media_sources`; paths are referenced, never copied; backups carry the references only).
- [x] Media tab on the project page: linked sources with label, sub-folder toggle, open/unlink; files listed on demand in sections per type (newest first) (images, videos, audio, PDFs, Office documents, design files; code, text, data and package files are not media and are skipped) with a name filter and a persisted preview-size switch (`appearance.mediaTileSize`) that changes the number of columns, plus a grid/list switch (`appearance.mediaView`) with a table view.
- [x] Image thumbnails through `notely-asset://media/<sourceId>/…` (images only, path re-validated against the source); other types show an icon.
- [x] Open with the default app, show in Explorer and copy path, all resolved in the main process from `{ sourceId, relativePath }`.
- [x] Scan limits (5 000 files, depth 12, hidden and tooling folders skipped, symlinks not followed), missing-path state, English and Portuguese, unit tests (`tests/unit/media.test.ts`) and accessibility audit of the tab.
