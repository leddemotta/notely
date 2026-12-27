# Changelog

All notable changes to Notely. Format based on Keep a Changelog; versions follow SemVer.

## [1.22.0] — 2026-12-27 — Faster media viewer, rename media from the viewer and from AI agents, expand or collapse all folders

### Added

- **Rename a file from the media viewer**: a pencil button next to Copy path (or **F2**) renames the file being viewed, on disk, with its extension kept; the viewer stays on the same file.
- **AI agents can rename linked media**: two new tools, `list_media` (the files of the folders linked in a project's Media tab, with type, size and date, optionally filtered by type or name) and `rename_media` (new file names, in place). The extension must stay the same, an existing file is never overwritten, nothing is moved or deleted, and each file is reported as renamed or failed with the reason. The open Media tab reloads by itself. Agents still cannot read the files or learn where the folders are on disk.
- **Notes sidebar: expand or collapse every folder** with one button next to New folder (it collapses while any folder is open, and expands all of them otherwise).

### Fixed

- **Media viewer: the next or previous file took long to appear, or the viewer stayed blank**, in folders with large photos. The grid was loading every photo at full size for its small tile, which kept the app busy and used a lot of memory (about 1 GB for 60 large photos). Tiles now show small thumbnails made by Windows (the same ones Explorer uses, for images and videos), the viewer loads the images before and after the one shown ahead of time, and a spinner is shown while a file is still loading. Quick clicks on the arrows in a row now each count.

## [1.21.0] — 2026-12-23 — ChatGPT and Codex for AI agents, videos in notes, notes tree drag and drop

### Added

- **ChatGPT and OpenAI Codex for AI agents.** A new ChatGPT / Codex tab in Settings › AI agents sets up the Codex CLI, the Codex IDE extension and the ChatGPT desktop app (they share `%USERPROFILE%\.codex\config.toml`): copy the `codex mcp add` command or the `[mcp_servers.notely]` configuration, or use **Configure automatically**, which saves a copy of the file first and changes only Notely's tables. It uses the same local bridge, token and tools as Claude and Antigravity; no OpenAI API key is needed.
- **ChatGPT on the web** through OpenAI's Secure MCP Tunnel, as a separate manual method: Notely explains the requirements and builds the `tunnel-client` commands for your tunnel ID (the bridge path is written with `/`, because `tunnel-client` reads `\` as an escape; the ID must be the full `tunnel_` + 32 characters from Platform › Tunnels). Notely never opens a port to the internet and cannot check your OpenAI account; ChatGPT is shown as connected only while it really has a session open.
- **Test connection** starts the bridge the way an agent does and reports Node, the token and whether Notely answered (or that every agent slot is taken). Each tab shows the apps connected right now.
- **Available tools**: the list of what agents can call, grouped in an accordion.
- **New agent tool `rename_folder`**: agents can rename a notes folder (the directory on disk moves too and the notes inside keep working).
- **Videos in notes**: the toolbar **Video** button (or `/` › Video) inserts a video file from the computer or a YouTube / Vimeo link; video files can also be dragged or pasted into a note. Files are copied into the project (up to 4 GB) unless they are in a linked media folder, where they are used in place; they play right in the note. YouTube and Vimeo show a card and load their player only when clicked (YouTube's privacy-enhanced mode, Vimeo with Do Not Track). In the Markdown a video is written as an image (`![title](clip.mp4)`), so other editors still show a link. Exports turn videos into links or their title.
- **Notes sidebar**: drag a note onto a folder, or a folder onto another folder (or onto "Drop here to move to the top level"); folders also have Move to. **F2** renames the note or folder clicked last.
- **Media viewer**: larger previous / next arrows just outside the left and right edges of the viewer, at the height of the preview; they replace the small arrows of the header (← and → still work).

### Changed

- **Settings › AI agents** shows one tab per app family (Claude, Antigravity, ChatGPT / Codex) instead of one long list.
- **AI agents: up to 32 at once** (was 8). Each open Claude Code or Codex window and the ChatGPT tunnel holds one connection, so 8 ran out quickly; the ones past the limit looked as if Notely were closed. Now an agent over the limit is told why and connects by itself as soon as a slot frees up.
- **Text can be selected and copied everywhere** in the app (titles, labels, descriptions); right-click on selected text offers Copy, and fields offer Cut, Copy, Paste and Select all.

## [1.20.0] — 2026-12-23 — Copy notes as Markdown, note order, media shortcuts

### Added

- **Copy a note as Markdown**: a button in the note header (next to Save), the note's ⋯ menu and the right-click menu of the notes sidebar (Copy as Markdown). The header and the ⋯ menu copy the text as it is in the editor; the sidebar copies the saved file without opening the note.
- **Sort the notes sidebar**: a sort button next to New folder offers Manual order (default), Title A–Z, Title Z–A, Last edited and Newest first, remembered in `general.noteSort` for every project. Pinned notes stay on top in every order; folders follow the title orders. In the manual order a note can be dragged within its folder or moved with Move up / Move down in its right-click menu, and the order is saved.
- **Media tab: back to top**. A round arrow button appears at the bottom right once the list has scrolled down, and scrolls back to the top.
- **Media viewer: Copy path** next to Show in folder copies the full path of the file being viewed.

## [1.19.0] — 2026-12-21 — Copy titles, editor zoom, media folders

### Added

- **Copy a task title** from its card (a button next to view and edit, on hover) or from its menus (Copy title).
- **Editor zoom**: 50% to 200% with the − / + buttons in the note's status bar, Ctrl and +, Ctrl and −, Ctrl+wheel; Ctrl+0 or a click on the percentage goes back to 100%. It applies to the visual and Markdown editors, is remembered and does not change the note or the rest of the window.
- **Media tab: browse by folder**. Every linked folder is shown at first; a click on a linked folder shows only its files, its sub-folders are listed with their file counts to go deeper, and the path above them goes back. With a single linked folder its sub-folders are offered right away. Type filters, search, selection and the viewer follow the open folder.

### Changed

- **Task view**: the title, the project, priority, status and day chips and the tags can be selected and copied with the mouse, like the description. Titles in the project's Tasks tab too.
- **Media tab**: a click on a linked folder shows its files instead of opening it in Explorer, which is still in its ⋯ menu (Open folder).

## [1.18.0] — 2026-12-16 — Task moods

### Added

- **Task mood**: mark a task 🤩 exciting, 😒 boring or 🫤 stuck (waiting on someone or something, not on you) from its menu (Mood), the smiley button of the task field or the edit dialog. An exciting task goes to the top of its column, above every other task, quick tasks included; boring tasks move below the regular ones and stuck tasks are always last. Inside each group the usual order applies (quick first, then priority, or the sort you chose). The emoji shows on the bottom-right corner of the card's project logo, in the task view and in the project's Tasks tab. AI agents can read and set it (`mood` on `create_task` and `update_task`).

### Changed

- **Media tab**: it was not obvious that a project can have several media folders. The button is now “Link folders”, a dashed “Link folders” chip sits after the linked folders, and a hint says you can pick several at once with Ctrl+click.

## [1.17.0] — 2026-12-15 — Tags for AI agents, card thumbnails, task view

### Added

- **AI agents (MCP)**: tags. `list_tags` and `create_tag` tools, and a `tags` field (tag names) on `create_task` and `update_task` that replaces the task's tags, creating the missing ones. Tasks returned to agents list their tag names. The open window reloads the tag list when an agent changes it.
- **Task card thumbnail**: a task with images shows its first image as a small thumbnail on the card (and on the card being dragged).

### Changed

- The date format chosen in Settings › General now also applies to the long day in the Daily Tasks header (with the weekday) and to dates in the task view older than a month.
- **Task view**: status, priority, project, day and tags moved from the header to the top of the content, so the header only holds the title. The project chip shows the project's logo (or its colour and initial), and the priority chip is filled with its colour (high red, medium amber, low blue).

### Fixed

- **AI agents (MCP)**: closing or restarting Notely ended the bridge, so Claude Code and other clients lost the Notely tools until the MCP server was restarted by hand (Claude Code showed it as failed even after `/mcp`). The bridge now stays up, reconnects when Notely is back, and tells the client to reload the tools; while Notely is closed it lists no tools and tool calls return a clear error.

## [1.16.1] — 2026-12-15 — Refresh button, Google Calendar times, Antigravity setup

### Added

- **Image thumbnail on task cards**: a task with images shows a small square preview of its first image on the right of its card (and while dragging it).
- **Refresh button** on Daily Tasks (next to the calendar): reloads the board, the day summary, quick notes, projects and tags, for changes made outside the window, such as by an AI agent.
- **AI agents (MCP)**: Settings › AI agents has copy-ready setups for **Antigravity**: the `agy mcp add …` command for the CLI (it also registers Notely for the Antigravity app) and the `mcpServers` block for editing `mcp_config.json` by hand.

### Changed

- **Add to Google Calendar** opens a small dialog first: pick the day and a start and end time (or All day), with 15 min / 30 min / 1 h / 2 h shortcuts; moving the start keeps the length, and an end before the start ends the next day. Times are sent with your time zone (`ctz`), so Google does not shift them. Quick tasks start with their own length.
- The blue frame around the main panel (above and below it, and on the right) now moves the window, like the title bar.
- Task card titles are semibold, so they stand out from the description and the details.

### Fixed

- **Media viewer**: the close button of the PDF and video preview did not respond. The tall viewer reached over the title bar, whose window-drag area swallowed the click. Dialogs, drawers, menus and the guided tour are now never part of the drag area.
- **AI agents (MCP)**: the copied Claude Code command (`claude mcp add …`) failed with "Invalid environment variable format: notely" because the server name came after the variadic `--env` option. The name now comes first.
- The task field on Daily Tasks had no visible border in the light theme.

## [1.16.0] — 2026-12-15 — Tags, task images, media previews, AI agents (MCP)

### Added

- **Tags** for tasks, projects, links, passwords and API keys: one shared list, picked (or created by typing a new name) in each item's form and shown as coloured chips on cards and rows. The board, Projects, Bookmarks, Passwords and API keys can be filtered by tag (items with every selected tag). Settings › Tags renames, recolours and deletes them. Tags of passwords and API keys are stored inside the encrypted vault record and the device-bound index, never in plain text.
- **Images on tasks**: paste (Ctrl+V), drop or pick images in the Edit task dialog; they are saved right away in the data folder (`attachments/tasks/`, included in backups), shown in the View task dialog with a full-size viewer and counted on the card. Duplicating a task copies its images.
- **Media previews**: videos show their first frame and PDFs their first page in the project Media tab, and a click opens an in-app viewer for images, videos and PDFs (zoom, previous/next with the arrow keys). Double-click still opens the file in its app. PDFs are rendered with pdf.js, offline.
- **Add to Google Calendar** in the task menus: opens Google Calendar in the browser with an all-day event already filled in (title, day, description). Notely does not sign in to Google; you review and save the event there.
- **Dictation on quick note cards**: the microphone is on every card, not only in the edit dialog.
- The project name on a task card (and in View task) opens the project.
- **AI agents (MCP)** (Settings › AI agents, off by default): Claude Code, Claude Desktop and other MCP clients on this computer can list, create and change projects' tasks, notes, quick notes and bookmarks and search them while Notely is open. The connection is a local Windows named pipe reached through the bundled bridge script (`resources/mcp/notely-mcp.cjs`, run with Node.js 18+); an access token encrypted for the Windows account is checked with a challenge–response on every connection and is only ever copied, never shown. Copy-ready setups for Claude Code (`claude mcp add …`) and Claude Desktop (`claude_desktop_config.json`), Regenerate to revoke. The vault, settings, backups and files outside Notely are never reachable. Open windows refresh when an agent changes something. See `docs/MCP.md`.

### Changed

- **Updates are checked right after Notely opens** (was 15 seconds later), and the "update available" notice stays until you dismiss it, so a new version is not missed. Downloading still waits for your click.

### Fixed

- **Clear formatting** with part of a line selected cleared only that text's bold, italics and links; before, it also turned the whole heading, list item or quote into a plain paragraph.

## [1.15.0] — 2026-12-09 — Floating quick note window, dialog layout, voice notes language

### Added

- **Floating quick note window**: the new button in the quick notes drawer header ("Open in a floating window", also "New quick note" in the tray menu) opens a small independent window with the quick note composer (project, dictation, Ctrl+Enter to add), so a note can be written next to a browser or another app. It stays on top of other windows while the pin is on (default), remembers its position and size (`window.quickNoteBounds`, `window.quickNoteOnTop`) and follows the theme and language of the main window. Notes go to the same list; the drawer refreshes when another window changes it (`quick-notes:open-window`, `quick-notes:set-window-on-top`, events `quick-notes:changed` and `settings:changed`).
- **Voice notes language** (Settings › General): the language of the text written from recordings is chosen apart from the interface language: same as the interface (default, as before), the language spoken (detected), Portuguese or English (`general.voiceLanguage`).

### Changed

- **Dialogs and drawers** have a fixed header and footer with full-width separators; only the content between them scrolls (`DialogBody`, `SheetBody`, `AlertDialogBody`). Titles are a little larger; the descriptions moved from the header to the top of the content, in a smaller size, so the header stays short.
- The quick notes drawer shows its title, a primary counter and the floating-window button in its header.
- Window controls (minimize, close) act on the window that asked, so the floating window has its own.

## [1.14.0] — 2026-12-08 — Date picker, date format, editor settings fixes

### Added

- **New date picker** (`components/shared/date-picker.tsx`): a button showing the date in your format opens a month calendar with a field to type the date (Enter applies it; impossible dates are refused) and Today / Tomorrow shortcuts. It replaces the browser date fields in the task edit dialog, the API key expiration (with "No date") and the "Move to" menus of tasks and board columns, where it opens as a "Pick a date" submenu and moves the task as soon as a day is clicked.
- **Date format setting** (Settings › General › Date format): Automatic (by language), ten presets (DD/MM/YYYY, MM/DD/YYYY, YYYY-MM-DD, D MMM YYYY…) or a custom pattern with tokens (YYYY, MM, M, MMM, MMMM, DD, D, ddd, dddd, [text]) with a live preview (`general.dateFormat`, `shared/utils/date-format.ts`). It applies to the date picker, task dates on project pages, day labels on the board and in the calendar drawer, API key expirations, backups, note history, deleted notes and the last update check. Long headings ("Tuesday, December 8, 2026") keep the language's full format.

### Fixed

- **Settings › Editor › Typography had no visible effect**: the number fields (font size, line height and the other numeric settings) undid every keystroke that passed through an out-of-range value, so "16" could not be changed to "18" by typing; they now keep the typed text, save once it is valid and fall back to the nearest valid value when you leave the field. Line height now applies to paragraphs, list items, quotes and table cells (Crepe forced 1.5).
- **Spellcheck** switches on and off right away (session-wide, `session.setSpellCheckerEnabled`) in both the visual and the source editor; before, it only changed after a restart and the source editor never checked spelling.
- The Editor settings note no longer says the preferences would be applied "in Phase 2"; "Word wrap" says it applies to the source editor.

## [1.13.0] — 2026-12-08 — Quick notes to the vault, guided tour, timer notifications

### Added

- **Save a key from a quick note to the vault**: the lock button on a quick note saves it as an API key or a password. The vault form opens with what Notely finds in the note: the secret (well-known key prefixes, `key:`/`token:`/`senha:`/`password:` lines or any random-looking token; selected text wins), the login, the website and a name. A locked vault asks for the master password first. After saving, the secret is replaced in the note by "[saved in the vault: name]" (Undo in the toast), so it does not stay in plain text.
- **Edit quick notes in a dialog**: the pencil button opens a larger editor with dictation; Ctrl+Enter saves. The inline text now highlights on hover and focus to show it can be edited in place.
- **Guided tour** for new installs: ten steps with a spotlight on the sidebar, task field, board, quick notes, calendar, projects, vault, search and settings (keyboard: arrows, Escape). Existing installs are not interrupted; anyone can replay it from Settings › General (`general.tourCompleted`).
- **Windows notification when a quick task ends**, even with Notely minimized or in the tray; clicking it brings the window back. It can be turned off in Settings › General (`general.timerNotifications`).

### Changed

- Dropdown, context and select menus have a solid background instead of a translucent one, so their items are easy to read.
- Dialogs are capped to the window height and scroll inside; the task edit dialog's description field scrolls after 40 % of the window height, so Save is always reachable.

## [1.12.0] — 2026-12-06 — Calendar drawer, quick notes drawer, quick tasks

### Added

- **Quick tasks**: the timer button in the task field (or "Quick task" in a card's menu) gives a task 15, 30, 45 or 60 minutes. It starts in "Doing" with a red countdown on the card, pause/resume and "+1" to give back a minute lost to a distraction. Quick tasks sit on top of every column, above high, medium and low priority. When the time runs out and the task is not done, it goes back to "To do" with low priority and a toast says so (checked from anywhere in the app and at startup). Completing a quick task ends its timer; moving it to "To do" pauses it. New columns `quick_minutes`, `timer_ends_at`, `timer_remaining_ms` (migration `0004_sharp_maddog`), IPC `tasks:timer` and `tasks:expire-timers`.
- **Calendar drawer**: the calendar icon in the Daily Tasks header opens a drawer with a month calendar where the days with tasks are marked (a primary dot for open tasks, green when all are done), followed by the upcoming and past days with their counts. Picking a day opens it on the board. IPC `tasks:calendar` (open and completed counts per day; "To do" included). Uses the shadcn `calendar` component (`react-day-picker`).

### Changed

- **Quick notes open in a drawer** on the right instead of splitting the screen with the board. Drag its left edge (or focus it and use the arrow keys) to change the width, which is remembered (`appearance.quickNotesWidth`, replacing `appearance.showQuickNotes`). The header button shows the number of notes.
- The History menu was replaced by the calendar drawer.
- The board column counters have a primary background.

### Fixed

- Escape now closes a board column menu or a task menu while its date field has the focus.

## [1.11.0] — 2026-12-06 — Board column menus, To do per day

### Added

- **Column menu** (⋯ at the right of each board column header, `modules/daily-tasks/column-move-menu.tsx`): To do and Doing move every card the column shows to today (when another day is shown), the next day, next week or a picked date in one step (`tasks:reschedule`, completed tasks never move; with filters on only the shown cards move and the menu says so). Doing also has "Apply priority order"; Done has "Clear completed".

### Changed

- **New tasks start in "To do"**: the board's task field, quick notes, "Create task" in a note and the project quick add create the task in "To do" for its day; dragging it to "Doing" starts it. The progress ring and the day summary count "To do" in the total, and the sidebar badge counts the open ("To do" and "Doing") tasks of today.
- **To do belongs to a day**: the first column lists the "To do" tasks of the day shown (`tasks:list { status: 'todo', date }`), and unfinished "To do" tasks from past days are carried over to today with the "Doing" ones, so a moved column shows up on its new day. Moving a single "To do" task to another day keeps it in "To do".
- The board columns scroll with a primary-coloured scrollbar (`.scrollbar-primary` in `globals.css`, same thin shape as the others).
- The header ⋯ "Day actions" menu is gone: its actions moved into the column menus, and "Move pending to next day" (`tasks:move-pending`) was replaced by the column move.

## [1.10.0] — 2026-12-05 — Daily Tasks kanban board

### Added

- **Daily Tasks board**: the start page is now a three-column kanban (`modules/daily-tasks/kanban-board.tsx`, `task-card.tsx`). **To do** lists the "To do" backlog of every project (archived projects excluded), **Doing** the tasks of the day (new tasks still land here) and **Done** the completed ones. Drag a card to another column to change its status (a backlog task dropped on Doing or Done is scheduled on the day shown), or use the statuses listed right in the card menu; dragging inside Doing or Done reorders the day in manual order. The status change is applied at once in the store and then saved. "Add to To do" at the foot of the first column creates a backlog task in the filtered project, or in the new-task project.
- **Task cards**: project logo on the left (or a square in the project colour with its initial), title, description, project name, priority and source-note link. A click opens the task, the eye and the pencil (on hover) view and edit it, a double-click renames it in place, and ⋯ or right-click opens the actions. Done cards are faded and struck through; the checkboxes are gone.
- **Priority filter** next to the project filter (all, high, medium, low, no priority).
- `tasks:list` accepts `status: 'todo'` for the backlog of every project, and `tasks:create` accepts `status: 'todo'` to create straight into it (General when no project is given).

### Changed

- **Daily Tasks header**: a progress ring with done/total, the day with its full date and a "done · doing" summary; on the right, in this order, ⋯ **Day actions** (Move pending to next day, Apply priority order, Clear completed, with counts), History, Quick notes (showing how many notes there are while the panel is hidden) and the previous / Today / next day switcher.
- The task adder comes first, with icon-only dictation and priority buttons (the flag takes the priority colour); the filter row (search, project, priority, sort) sits below it. The All / Pending / Completed tabs are replaced by the columns, and "Apply priority order" moved from the sort menu to Day actions.
- The quick notes panel opens narrower (28 %) so the board keeps most of the width; it can still be resized.
- `PageShell` accepts `leading` (before the title) and `titleAddon` (muted text after it).

## [1.9.0] — 2026-12-04 — Voice transcription, lists while locked, media selection and bulk rename

### Added

- **Offline voice transcription, live** (`components/shared/voice-recorder.tsx`): a microphone button in the note editor header, the Daily Tasks "new task" field, the task edit dialog (description) and the quick notes composer. The microphone is tapped through Web Audio at 16 kHz (`lib/audio-capture.ts`), the stream is cut into segments at natural pauses (about 0.7 s of silence, 1.5–20 s per segment, energy-based with an adaptive noise floor) and each segment is transcribed while the next is being spoken, so the words appear in the note or field as you talk, in order. Record, pause, resume, stop and discard with a `MM:SS` timer and a 15-minute cap; the audio never touches the disk: the PCM samples go over IPC (`speech:transcribe`) to a `TranscriptionService` in the main process that runs `onnx-community/whisper-base` locally with `@huggingface/transformers` (ONNX Runtime, CPU, quantised decoder). The model (~150 MB) is downloaded once into `<userData>/models/whisper` with progress pushed to the renderer (`speech:model-progress`, "Downloading voice model (first time only): 45%") and then works fully offline; no API keys or paid services. Silence is detected before loading the model, model artefacts such as `[música]` are stripped, and the transcript is inserted at the cursor (rich and source editors gain `insertText`) or appended with clean spacing in the text fields. Saving a note or task while recording finishes the recording first. The language follows the interface language (Portuguese / English). Microphone permission is the only `media` permission the window grants (audio only). Unit tests in `tests/unit/speech.test.ts`.
- **Vault lists while locked**: Passwords, API keys and the project Credentials tab now show names, categories, websites, types, environments and expiry dates while the vault is locked, from a new device-bound index (`vault/index.enc`, encrypted with Windows DPAPI through `safeStorage`; it never contains secrets, login identifiers, notes or descriptions). Secrets, logins and notes show "Unlock to see"; revealing, copying, adding, editing or deleting opens an **Unlock vault** dialog (`components/shared/unlock-vault-dialog.tsx`, also available from the page header) with the usual unlock, PIN, recovery and erase forms. The full-page lock screen remains for vault creation and when the index is unavailable (vault never unlocked on this Windows account or `safeStorage` missing). New IPC channel `vault:list-index`.
- **View task** (`modules/daily-tasks/task-view-dialog.tsx`): a read-only dialog with the full title, description, status, priority, project and date, opened from the task actions (⋯ and right-click) or by clicking the truncated description, with an Edit button that switches to the edit dialog.
- **Media selection and bulk rename**: a "Select files" mode on the project Media tab with checkboxes on tiles and rows, select all / clear, and "Rename…" for the selection (`modules/projects/media-rename-dialog.tsx`): one base name for every file plus a zero-padded sequence number before or after it, configurable start number, live preview, extensions kept. Single files can be renamed from their menus too. Renaming happens in the main process (`media:rename-files`): names are validated against Windows rules, paths re-validated against their source, existing files are never overwritten (`TARGET_EXISTS` per file), and a single-file source follows its file. Unit tests in `tests/unit/media.test.ts`.

### Changed

- Daily Tasks and project tasks are **sorted by priority automatically**: a new task is placed after the last open task of the same or higher priority (high → medium → low → none), and changing a task's priority re-places it the same way. Manual drag order is kept inside a priority level and completed tasks do not move.
- Task menus (⋯ and right-click): **Duplicate** is now a submenu with Same day (right after the source, as before), Today, Yesterday, Tomorrow and Next week; a copy on another day is a new Doing task placed by priority (`tasks:duplicate` accepts an optional `scheduledDate`). **Move to** gains Yesterday.
- **Sort menu** above the Daily Tasks list (`general.taskSort`, persisted): Manual order (default, drag and drop), Priority, Title A–Z or Newest first. Under a derived sort the drag handles are disabled and the hint explains how to get them back. The menu also has **Apply priority order**, which writes the priority order into the saved manual order.
- The project Media tab renders files **progressively**: 60 at a time, more as the list scrolls (IntersectionObserver sentinel with a "Loading more" fallback button), restarting from the first page when the filter, sort or view changes. Section counts still show the full totals.
- Project logos in the sidebar favourites, the Projects list and the project page header now **cover** their tile (`object-cover` inside a 4px padding), so portrait and landscape images fill the square instead of being letterboxed.
- Permission handling (`src/main/security/window-security.ts`) allows `media` requests for audio capture only; video, screen and every other permission stay denied.
- `electron-builder.yml` keeps the Windows x64 ONNX Runtime binaries unpacked from the asar and drops the macOS, Linux and ARM builds from the installer.

## [1.8.0] — 2026-12-03 — Quick notes scratchpad, Repositories category, checklist styling and compact density

### Added

- **Quick notes** scratchpad panel on the home page (Daily Tasks), split 50/50 with a resizable divider and a persistent header toggle (`appearance.showQuickNotes`) so Daily Tasks expands to 100% when hidden. Backed by a new `quick_notes` SQLite table (migration `0003_colorful_sprite.sql`), `QuickNoteService`, and typed IPC channels (`quick-notes:list`, `quick-notes:create`, `quick-notes:update`, `quick-notes:delete`, `quick-notes:transfer-to-note`). Each block is an auto-growing, auto-saving textarea that can be linked to a project, dispatched to an existing or newly created project note (with an option to remove after transferring, enabled by default), or converted into a daily task. Unit tests in `tests/unit/quick-note-service.test.ts`.
- Default **Repositories** bookmark category seeded alongside the built-in categories in `src/main/database/client.ts`.

### Changed

- Checked task list items in the note editor (`components/editor/editor-theme.css`) now render with a full-line strikethrough and muted/faded text while leaving nested sublists untouched.

### Fixed

- **Interface density** (`comfortable` / `compact` in Settings › Appearance) now actually tightens paddings, gaps and row heights across the app shell, page headers, settings, sidebar, cards, tables, task/bookmark/quick-note rows, dialogs and editor via `:root[data-density='compact']` rules in `styles/globals.css`.

## [1.7.0] — 2026-12-02 — General project, compact three-column lists, note heading scale

### Added

- Built-in **General** project (`Geral` in Portuguese) for notes that do not belong to a project. It is created on startup when missing (fixed id `00000000-0000-4000-8000-000000000001`, `src/shared/constants/projects.ts`, named after the app language at the time) and listed before the other projects with a "Built-in" badge. It cannot be deleted, renamed or archived: the actions menu hides Archive and Delete, the edit dialog keeps name and status read-only, and the main process rejects such changes (`ProtectedProjectError`, IPC `FORBIDDEN`). Description, colour, logo, favourite and the other statuses can still be changed. The project DTO gains `isSystem`. Unit tests in `tests/unit/project-service.test.ts`.
- Tasks always belong to a project: a task created without one goes to **General**, so does a task whose project is removed from it (Daily Tasks, project Tasks tab, task menu and edit dialog no longer offer "No project"; the new-task picker starts on General), and tasks left without a project (older data, deleted project) are adopted by General at startup and with the daily carry-over. The "No project" filter on Daily Tasks is gone.

### Changed

- Note editor headings (`components/editor/editor-theme.css`) now share one family and the semibold weight on every level, with a smaller scale that starts at the old h4 size: h1 1.75em, h2 1.5em, h3 1.3125em, h4 1.1875em, h5 1.0625em, h6 1em, with tighter top margins.
- Favourite project logos in the sidebar sit on a chip in the sidebar accent colour (with a thin ring) instead of a fixed white square, so they follow the light, dark and primary-framed themes.
- Completed tasks (Daily Tasks and the project Tasks tab) are struck through across the whole row, from after the checkbox to the row actions, instead of only the title text.
- Bookmarks are listed as compact rows in up to three columns (one on narrow windows, two from `md`, three from `xl`) with the favicon, title, host and category, replacing the table-like list. Each row shows Favourite, **Edit** and Open in browser buttons; the right-click menu is unchanged. The grid-card view (still behind `GRID_VIEW_ENABLED`) also gets an Edit button.
- Unlocking the vault with a wrong master password or PIN, and restoring a vault backup with a wrong password, no longer clears the field: what was typed stays visible so it can be checked and corrected (only a PIN that was just disabled clears it, since the form switches to the password tab).
- Projects page lists projects as compact rows in up to three columns too (avatar, name with the favourite star, status · notes · last update, actions menu), replacing the table-like list; the status Badge is gone from the list, the description is the row tooltip.
- Project page › Links uses the same compact rows in up to three columns as the Bookmarks page (shared `modules/bookmarks/bookmark-row.tsx`: favicon, title, host · category, Favourite, **Edit** and Open in browser), replacing the cards. Editing from the project page was not possible before (only from the right-click menu on the Bookmarks page).

## [1.6.2] — 2026-12-02 — Note editor context menu, floating selection toolbar, Clear formatting and vault throttle fix

### Added

- Note editor right-click context menu (`components/editor/editor-context-menu.tsx`) with Cut, Copy, Paste, Paste as plain text, Format submenu (bold, italic, underline, strikethrough, highlight, inline code), **Clear formatting**, Create task, Undo and Redo. New IPC channel `window:edit-action` for native Chromium clipboard actions (`cut`, `copy`, `paste`, `pasteAndMatchStyle`).
- Keyboard shortcut `Ctrl+\` for **Clear formatting** (`Mod-\` in the Milkdown keymap, shown on the toolbar tooltip, in the floating selection toolbar, in the right-click menu and in Settings › Keyboard Shortcuts, and reserved against global shortcut conflicts).

### Changed

- Floating selection toolbar (`components/editor/selection-toolbar.ts`): added **Clear formatting**, **Bulleted list**, **Numbered list** and **Checklist** toggles, removed **Strikethrough** and **Inline math**, and localised the button tooltips.

### Fixed

- **Clear formatting** now also lifts selections out of bulleted, numbered, task and nested lists as well as blockquotes (including mixed/full-document selections), instead of leaving list items wrapped.
- Vault unlock throttling now awaits persisting `throttle.json` before resolving/rejecting unlock attempts, preventing a background-write race on shutdown and test teardown (the `1.6.1` tag was never published as a release because of this race).

## [1.4.0] — 2026-12-01 — To-do tasks, favourite project layouts, Passwords and API keys together

### Added

- Task status **To do** (`todo`) besides Doing (`pending`, still the default) and Done. The task actions (⋯ and right-click) gain a Status submenu. To-do tasks are hidden from Daily Tasks (day list, history, progress, sidebar count, carry-over) and only show inside their project's Tasks tab, which is now split into Doing, To do and Done sections and has the same task actions and edit dialog as Daily Tasks. A to-do task needs a project: the option is disabled without one, and a to-do task that loses its project (project removed or deleted) becomes Doing again. Moving a to-do task back to Doing schedules it for today; moving it to a day also makes it Doing; checking it completes it. Global search opens to-do tasks in their project. No migration (the status column is plain text).
- Two layouts for **favourite projects** in the sidebar, switched with the button next to the section title or in Settings › Appearance › Sidebar (`appearance.favoriteProjectsView`, `list` by default). **List with summary**: a larger mark with the project name and a second line with open tasks (Doing + To do) and notes. **Grid**: four tiles per row with the logo or initials, the name and summary in the tooltip, and the open project named under the grid. Collapsed to icons, both show one mark per row. `tasks:summary` now also returns `openByProject` (unfinished tasks per project id). Component in `components/shared/favorite-projects.tsx`.

### Changed

- Project tab counters (Notes, Tasks, Links, Media, Credentials) are small red counter badges (white number, black in dark mode); the Daily Tasks counter in the sidebar menu uses the same badge in white with the number in the sidebar colour. Shared `components/shared/count-badge.tsx`; hidden when zero. The Tasks count includes Doing and To do.
- Passwords and API keys share one route: the sidebar has a single **Passwords** item and the page switches between Passwords and API Keys with tabs (`/passwords` and `/passwords/api-keys`; the old `/api-keys` link redirects). The command palette, project Credentials tab links and the vault lock icon on the menu item follow. The "Vault locked / unlocked" item, the theme switcher and the version line at the bottom of the sidebar are gone for a cleaner look (theme stays in Settings › Appearance, version in Settings › About; `theme-switcher.tsx` removed); the vault is still locked from the Lock button on both pages, from the command palette and its shortcut, or by auto-lock.
- Sidebar menu items (primary navigation, favourite projects, Settings) have a tighter 8 px corner radius on hover and selection (`rounded-md` in `sidebarMenuButtonVariants`), instead of 14 px.
- Daily Tasks add bar: the project picker shows each project's logo (colour dot when it has none), and the button shows the selected project's logo.

## [1.3.0] — 2026-12-01 — Project Media tab, full-window focus mode, Links

### Fixed

- Note editor **focus mode** now fills the whole window: the sidebar, the title bar, the project header and the note tree are covered and only the editor (header, toolbar, text, status bar) remains. The editor header drags the window meanwhile. Esc leaves focus mode unless a dialog, menu, slash menu or source search panel is open, in which case Esc closes that first. Before, the button only narrowed the text column.

### Changed

- Bookmarks are called **Links** in the Portuguese interface (navigation, page, project tab, command palette, dialogs and toasts; the favourite star keeps saying "favorito"). The Bookmarks section uses a link icon instead of the bookmark ribbon in both languages (sidebar, command palette, empty states).

### Added

- Project **Media** tab: link folders or single files from anywhere on this computer to a project (Notely only stores the paths; nothing is copied or moved). Only media is listed (Images, Videos, Audio, PDFs, Documents such as Office files and e-books, and Design files such as SVG, PSD, AI or Figma); source code, text, data and package files are left out. Files are listed on demand in sections per type, newest first inside each section, with a name filter, image thumbnails, double-click to open with the default app, and a right-click menu with Open, Show in folder and Copy path. Each linked folder can get a label, include or exclude sub-folders, be opened in Explorer or unlinked; folders that are not available (moved, drive unplugged) are marked. New table `media_sources` (migration `0002_media_sources`), new IPC channels `media:list-sources/add-source/update-source/remove-source/scan/open-file/reveal-file/open-source`, new asset protocol host `notely-asset://media/<sourceId>/…` (images only). Scans stop at 5 000 files and 12 levels; hidden folders, `node_modules`, `.git` and similar are skipped and symbolic links are not followed. A preview-size switch (small, medium, large, extra large) changes the tile width and therefore the number of columns; the choice is saved in `settings.json` (`appearance.mediaTileSize`). A grid/list switch (`appearance.mediaView`) shows the same files as a table with one row per file (preview, name and sub-folder, type, size, modified, linked folder, actions); its column headers sort each section (click again to flip the direction, newest first by default).
- Sidebar menu items (primary navigation, favourite projects, Settings, Theme, Vault) are bold.
- Unfinished daily tasks follow you: pending tasks from past days are carried over to today (appended in their original order) when Today opens, at startup and when the calendar day changes while Notely runs in the tray, until they are completed. Completed tasks stay on their day in the history. New IPC channel `tasks:carry-over`.
- Task rows have a delete button (trash icon, shown on hover or keyboard focus) and a ⋯ button that opens the same actions as the right-click menu (edit, priority, project, move to, duplicate, delete). Both menus render one shared list (`task-actions-menu.tsx`); picking a priority or project now closes the menu.
- Task rows show the project's logo when it has one (name in a tooltip), otherwise the project tag in the project's color.
- Projects can use a custom color besides the presets: a native color picker swatch plus a hex field (validated as `#rrggbb`).
- Vault recovery key: a new vault shows a one-time recovery key (copy button, must confirm it was saved); existing vaults can create one in Settings › Security. "Forgot your master password?" on the unlock screen sets a new master password with the recovery key, keeping every credential. Without a key, the vault can be erased and recreated (type ERASE); an encrypted copy is kept as `vault/reset-<timestamp>.notelyvault`. New IPC channels `vault:recovery-create`, `vault:recover`, `vault:reset`; the keyring gains an optional `recovery` slot (older keyrings keep working).
- Every password and PIN field (vault setup and unlock, change master password, PIN, backup restore) has an eye button to show or hide what was typed (`components/shared/password-input.tsx`).
- Daily Tasks: checked tasks move to a collapsible "Completed" section below the pending ones (unchecking moves them back; drag reorders within each section). When everything is done, a short "All tasks for this day are done." line is shown.

### Changed

- Project page: the About band (logo, description, status) uses the same corner radius and light shadow as the tab content frames below it.
- Tabs (line variant): the active tab's label and underline use the primary color instead of the foreground color (the lighter `--sidebar-primary` blue in the dark theme, which keeps WCAG AA contrast on the dark background).
- Dashboard shell redesigned with a uniform 12 px `primary`-colored outer border (top, right, bottom) and `variant="inset"` expandable/collapsible sidebar surrounding a rounded `bg-background` content panel (`SidebarInset`), with discreet integrated window controls in the panel's drag bar, WCAG AA contrast on `--primary` in both themes, and rounded white chips behind favorite project logos.
- Note editor: the left block handle ("+" and drag grip) is hidden; the "/" slash menu keeps working.
- Project Notes workspace reorganized inside a framed rounded card aligned with the page margins (`px-6 py-4`), with a clean neutral sidebar surface (`bg-muted/30`), clear top creation actions (`New note` + `New folder`), hover quick-add on folders, and a dedicated footer for templates, import, and trash.
- Projects and Bookmarks always use the list view; the grid/list toggle is hidden. The grid view is kept in the code behind `GRID_VIEW_ENABLED` (`lib/view-mode.ts`) to bring it back later. Project rows expose list semantics to screen readers.
- The Production environment badge on API keys is green (was red), in the API Keys table and the project Credentials tab.
- Project page: the Overview tab is gone. A project opens straight on its Notes, with a compact About band (logo, description, status, last update, open folder) above the tabs. Website and repository appear in the band as links only when set (the header buttons were removed). A new Credentials tab lists the API keys and passwords assigned to the project in the vault, with timed reveal and copy, and adds new ones with the project preselected. Old `/projects/:id/overview` links open the Notes tab.
- The title bar holds the search box (Ctrl+K) on the left and the Windows caption buttons on the right, with a bottom border separating it from the page header. The sidebar expand/collapse button moved next to the logo in the sidebar's brand band (below the icon when collapsed), and the breadcrumb was removed because it repeated the page title.
- API Keys and Passwords tables have a Description column (the password's notes), clamped to two lines with the full text on hover.
- Projects and Bookmarks list views show the description between the name and the other details (full text on hover).
- Favorite projects in the sidebar show the project logo, or its initial on the project color (previously a small color dot, invisible without a color).
- Selected text in notes (rich and source editors) is highlighted with the primary color.
- Horizontal rules (separators) in notes use the primary color.
- Note editor colors follow the theme with WCAG AA contrast: text colors adjust lightness per theme, background colors become deep tints in dark mode, the highlight, links and inline code were retuned, and code blocks use theme-aware syntax colors (also in the Markdown source editor) instead of a dark-only theme.

### Fixed

- Daily Tasks › History did not list days whose tasks were added after the page opened (for example a task created on a past day); the list now refreshes every time the menu opens.
- Editor toolbar: the Checklist button did nothing (it crashed), and Clear formatting stopped before turning headings back into paragraphs. The list buttons are now toggles: they wrap, unwrap, and convert between bulleted, numbered and checklist.
- The floating toolbar shown on text selection, list bullets and block handles were nearly invisible (painted with the border color), especially in dark mode.
- Editor accessibility: the document and code blocks have accessible names, the table "+" buttons are labelled, and lists expose valid list semantics to screen readers.

### Tests

- Completed section e2e test; axe audit of a note using every editor element (headings, marks, colors, lists, checklist, quote, code, table, rule, floating toolbar) in light and dark.
- Unit test for the carry-over (order, completed and future tasks untouched, idempotent); e2e tests for the row delete button, the ⋯ actions menu, a custom project color shown on a task and a task carried over from the previous day.

## [1.1.5] — 2026-11-29 — Sidebar brand band and settings fix

### Changed

- Sidebar header is now a full-width primary band, 64 px tall in both states, with the dark-mode logo (larger) and, when collapsed, the new dark-mode icon in every theme; clicking it goes back to the start page. Sidebar assets regenerated from the updated `docs/logo-*-mode.webp` and new `docs/notely-icon-dark.webp`.
- Sidebar navigation icons use the primary color (the lighter sidebar primary in dark mode, for contrast).

### Fixed

- Changing any setting reset the other fields of its section to their defaults: collapsing the sidebar, for example, switched the theme back to "system" (dark on a dark Windows). Zod 4 keeps `.default()` inside `.partial()`, so settings patches are now validated by a schema without field defaults.

### Tests

- Regression test: a patch parsed at the IPC boundary only changes the fields it names.

## [1.1.4] — 2026-11-29 — Delete fixes

### Fixed

- Deleting a project failed on Windows with `EPERM` while the app was running: the note file watcher kept the project's folders open, so moving them to the trash was refused. The watcher now releases a directory before it is moved (projects, folders, folder renames) and restores it if the move fails; transient lock errors (antivirus, search indexer) are retried briefly.
- Confirmation dialogs (delete project, folder, note, bookmark, vault entry, clear completed tasks, empty trash) now close when the action is confirmed.

### Tests

- Regression test with the real file watcher (fails with `EPERM` without the fix) and an e2e test that deletes a project with notes and checks the dialog closes.

## [1.1.3] — 2026-11-29 — Close to tray by default

### Changed

- Closing the window now keeps Notely running in the system tray, off the taskbar, by default (Settings › General › Minimize to system tray). The first time per session a tray notice explains where the app went; click or double-click the tray icon to reopen it, and quit from the tray menu. Existing settings files keep the value they already have.

### Fixed

- Release workflow created two GitHub releases per tag (electron-builder's parallel uploads each created one), which made `latest.yml` unreachable for 1.1.2. The workflow now creates a draft release with notes from this changelog first, uploads into it, checks the installer and `latest.yml` are present, then publishes it.

## [1.1.2] — 2026-11-29 — New logo and app icon

### Changed

- New Notely icon for the executable, installer, shortcuts, window, taskbar and tray (replaces the Electron template icon). Generated from `docs/notely-icon.webp` into `build/icon.ico` (16–256 px), `build/icon.png` and `resources/icon.png`.
- Sidebar shows the Notely logo: dark text in the light theme, white text in the dark theme, and only the icon when the sidebar is collapsed.

## [1.1.1] — 2026-11-29 — Release pipeline fix

### Fixed

- Release workflow: clean installs failed with `ERR_PNPM_IGNORED_BUILDS` because pnpm 12 wanted a decision about better-sqlite3's build script; it is now explicitly skipped (the package ships N-API prebuilds). The 1.1.0 tag was never published as a release.
- Workflow actions updated to `actions/checkout@v5` and `actions/setup-node@v5`.

## [1.1.0] — 2026-11-29 — Automatic updates

### Added

- Updates from the public GitHub Releases of `leddemotta/notely` (electron-updater): automatic check at startup and every 6 hours (can be turned off in Settings › About), manual "Check for updates", download with progress, "Restart and update". Downloads and installs always need a user action.
- Toasts when a new version is available and when it is ready to install.
- Release workflow (`.github/workflows/release.yml`): pushing a `vX.Y.Z` tag that matches `package.json` runs typecheck, lint and unit tests on Windows, builds the installer and publishes it with `latest.yml`.

### Security

- Only the main process contacts GitHub; nothing about the user or their data is sent. electron-updater checks the installer's SHA-512 against `latest.yml` over HTTPS. Release notes are shown as plain text, never as HTML. The installer is not code-signed, so Windows signature verification is not available.

## [1.0.0] — 2026-11-29 — Phase 7 (Finalization)

### Security (independent review)

- Renderer can no longer set the backup location through `settings:update`; the folder is chosen in a native dialog and must be a local drive path (UNC, device and URI paths are refused everywhere a user folder is used, including before `shell.openPath`).
- `backup:restore` accepts only the name of a backup listed in the backup folder (or opens a dialog); `vault:import-backup` uses the file picked in the main process. The renderer never supplies file paths.
- Vault: restoring a backup over an existing vault requires it to be unlocked and saves the previous vault as `pre-import-<timestamp>.notelyvault`; removing the PIN requires an unlocked vault; Argon2 parameters read from files are capped (≤256 MiB, ≤10 passes, ≤4 lanes); unlock throttling is persisted across restarts and unlock attempts run one at a time.
- Bookmark fetcher rewritten on `node:http(s)` with a DNS lookup that validates every resolved address at connect time (no DNS-rebinding window); blocklist extended (NAT64, 6to4, Teredo, IPv4-compatible IPv6, fe80::/10, fec0::/10, 198.18/15, 192.0.0/24, documentation ranges).
- Export: images outside the project, absolute/UNC/`file:` paths and remote images are no longer embedded by Pandoc (remote images become links); `<script>`, `<iframe>`, `<object>`, `<embed>`, `<link>`, `<meta>` and `<base>` are stripped before conversion.
- Main window may only navigate to the exact renderer file; dropping files on the window never navigates; only the main window is trusted for IPC.
- Production CSP no longer allows `ws://localhost`/`http://localhost`; the asset protocol no longer serves `originals/` and sends `nosniff` plus a sandboxing CSP.
- Electron fuses: RunAsNode, NODE_OPTIONS and inspector arguments disabled; cookie encryption, embedded asar integrity validation and load-from-asar-only enabled.

### Accessibility

- axe-core audit (WCAG 2.1 A/AA) of all main screens in both themes added to the e2e suite: 0 serious/critical violations.
- Light `--muted-foreground` darkened slightly (contrast 4.15 → 4.61 on muted surfaces); select triggers, switches and number inputs have accessible names; settings rows are labelled groups; visible text is part of button names; invalid listbox separators removed from the command palette; project avatar initials pick black or white for contrast.

### Performance

- The notes workspace (Markdown editors) is loaded on demand: the initial renderer bundle drops from 6.3 MB to 2.5 MB; launch to the first screen takes about 1.2 s.

### Packaging

- NSIS installer `notely-1.0.0-setup.exe` validated: silent install, smoke run of the packaged app (UI renders, database and migrations load), in-place upgrade from 0.6.0 keeping data, uninstall leaving user data untouched.
- Smoke-check log line (`NOTELY_AUTOQUIT_MS`) reports how many elements the packaged UI rendered; renderer crashes and preload errors are logged.
- Third-party licence list (`docs/THIRD-PARTY-LICENSES.md`, also shipped in `resources/`).

## [0.6.0] — 2026-11-29 — Phase 6 (Productivity and Settings)

### Added

- Global search (`search:global`, `SearchService`): FTS5 full-text over notes (prefix matching, highlighted snippets, deleted notes excluded) plus projects, tasks and bookmarks. The vault is never searched or indexed.
- Command palette: live search results (notes, projects, tasks, bookmarks) above the commands; new commands for API keys, passwords, templates, shortcuts, backup now and the data folder; shortcut labels follow custom bindings.
- Keyboard shortcut customization in Settings › Keyboard Shortcuts: click and press the new keys; conflicts and reserved editor/OS keys are refused; per-shortcut and global reset. New global shortcut: global search (Ctrl+Shift+F).
- System tray (when "Minimize to system tray" is on): closing the window hides it; the tray menu opens Notely, creates a task, locks the vault or quits.
- Start with Windows (login item, applied by the installed app).
- Data directory change: copies the data to an empty folder (consistent SQLite snapshot, no logs), writes the location pointer and asks for a restart; the old folder is kept.
- Full backups (`BackupService`): zip with manifest, SQLite snapshot (`better-sqlite3` backup API), notes/assets, encrypted vault files, bookmarks, templates, history, trash and settings. Manual backup, automatic schedule (daily/weekly/monthly, checked at startup and every 3 h), retention, custom location, list with restore buttons.
- Restore: archive validated (manifest, database present, every entry path checked against traversal and an allow-list), safety backup created, archive staged and applied on the next start before the database opens.
- Note templates (`TemplateService`): 5 built-in templates in English and Portuguese (meeting notes, daily log, project brief, bug report, decision record), user templates as Markdown files in `templates/`, placeholders `{{title}}`, `{{project}}`, `{{date}}`, `{{time}}`, `{{datetime}}`, "New note from template" dialog with preview, "Save as template" in the editor menu.
- Unit tests for search, backup/restore/relocation and templates; e2e tests for global search, template notes and backups.

### Changed

- API Keys / Passwords palette commands open the add dialog directly (`?new=1`).
- Settings descriptions wrap on word boundaries.
- All "arrives in Phase N" placeholders removed.

## [0.5.0] — 2026-11-29 — Phase 5 (Security Vault)

### Added

- Encrypted vault in the main process (`VaultService`, `vault-crypto.ts`): Argon2id (64 MiB, 3 passes) derives the key-encryption key from the master password; a random 256-bit data key encrypts every record with AES-256-GCM (unique 12-byte nonces, AAD bound to record id and field).
- Each record is sealed in two parts (metadata and secret): listing decrypts metadata only; secrets are decrypted one at a time on reveal or copy.
- Files `vault/keyring.enc`, `vault/credentials.enc` and optional `vault/pin.enc`; SQLite only keeps non-sensitive pointers (`vault_entries`: kind + project).
- First-run vault creation with strength meter and no-recovery warning; unlock with exponential throttling after 3 failures; change master password (re-wraps the data key only).
- Optional PIN unlock bound to the Windows account (PIN-derived key + `safeStorage`/DPAPI); offered only when device protection is available; disabled after 5 wrong PINs.
- Automatic lock on inactivity (configurable), Windows session lock, suspend, minimize (optional) and Ctrl+Shift+L; the data key is zeroed on lock and the UI drops every summary.
- Clipboard protection: secrets are copied by the main process and cleared after the configured timeout only if the clipboard still holds them; also cleared on lock.
- API Keys and Passwords pages on real data: add, edit (blank secret keeps the stored value), delete, reveal for 10 s, copy, filters, project relation, expiry badges.
- Password generator inside the password form ("Use password") and copy with auto-clear.
- Settings › Security: change master password, PIN set-up/removal, encrypted vault backup export and restore (`.notelyvault`, opens only with its master password).
- `vault:*` IPC channels and the `vault:state-changed` event; unlock-type calls return typed results so errors are translated.
- 13 unit tests (crypto, tampering, throttling, PIN, auto-lock, clipboard, backup, no plaintext on disk) and an e2e test of the whole vault flow.

### Changed

- All demonstration data removed (`demo-data.ts` deleted). Every module now uses real, persisted data.
- Uses the Electron 45 async clipboard and `safeStorage` APIs (`encryptStringAsync` / `decryptStringAsync`).

## [0.4.0] — 2026-11-29 — Phase 4 (Bookmarks)

### Added

- Bookmarks persisted in SQLite (`bookmarks:*`, `categories:*` IPC channels, `BookmarkService`, `BookmarkRepository`): add by URL, edit, delete with confirmation, favorite, copy address, open in the default browser, refresh metadata.
- Automatic metadata retrieval in the main process with fetch + Cheerio (no JavaScript executed): title, description and favicon. Guards: http/https only, no credentials in URLs, DNS-resolved addresses must be public (loopback, private, link-local, CGNAT, multicast and metadata ranges refused), every redirect re-validated (max 5), 10 s timeout, 2 MB HTML and 512 KB favicon limits.
- Favicons cached under `favicons/` and served through `notely-asset://favicons/` with a strict file-name check.
- URL normalisation and duplicate detection (warning while typing; adding again is an explicit choice).
- Category management (create, rename, delete; bookmarks keep existing without a category) on top of the 15 seeded defaults.
- Grid and list views, search, category/favorites and project filters, context menu.
- Project page: Bookmarks tab with real data and an "Add bookmark" button pre-filled with the project; command palette "Add bookmark" opens the dialog.
- `CONFLICT` IPC error code with details (used for duplicates).
- Unit tests for SSRF protection, URL normalisation and the bookmark service; e2e test that adds a bookmark and finds it after a restart.

### Changed

- Demo bookmark data, the demo store and the fake loading hook removed. Only the vault still uses demo data.

### Dependencies

- `cheerio` (HTML parsing), `hash-wasm` (Argon2id for Phase 5), `adm-zip` (backups in Phase 7).

## [0.3.0] — 2026-11-29 — Phase 3 (Daily Tasks)

### Added

- Tasks persisted in SQLite through IPC (`tasks:*` channels, `TaskService`, `TaskRepository`): create with title only, edit (title, description, project, priority, date) in a dialog or inline, complete/uncomplete with `completed_at`, duplicate, delete, reorder by drag and drop (order saved per day), move a task to today/tomorrow/next week/any date, move all pending tasks of a day to the next day, clear completed with confirmation.
- Day navigation with a History menu listing past and upcoming days that have tasks; daily progress; overdue counter; sidebar badge with today's pending count.
- Project page: Tasks tab lists the project's tasks (any day) with a quick-add field.
- "Create task" from the note editor stores the note reference; tasks show a link that opens the source note (`/projects/{id}/notes?note={noteId}`).
- Unit tests for the task service (ordering, toggling, relations, reorder/duplicate, move pending, clear completed, summary, day history) and an e2e test that adds and completes a task and checks it survives a restart.

### Changed

- Demo task data removed; only bookmarks and the vault remain demo until their phases.

## [0.2.0] — 2026-11-29 — Phase 2 (Projects and Notes)

### Added

- Real project management through IPC: create, edit (name, description, links, color, status, favourite), logo upload, archive, delete (project directory moved to `trash/`), project directory structure `projects/{id}/{logo,notes,assets,originals}`.
- Folders as real directories and notes as real Markdown files (`notes/…/Title.md`): create, rename (file follows the title), move between folders (relative image links rewritten), duplicate, pin, favourite, reorder, soft delete to `trash/notes`, restore, permanent delete.
- Markdown editor: Milkdown Crepe visual mode, CodeMirror 6 source mode and split view over the same document; fixed toolbar; Crepe slash menu with a Notely "Create task" entry; underline/highlight/superscript/subscript/text and background color extensions; LaTeX; images stored in `assets/` and served through the `notely-asset://` protocol.
- Autosave (configurable interval), Ctrl+S, save status, word/character counts, focus mode, find/replace in the source view.
- Version history (`history/{noteId}`) with preview and restore; external change detection (file watcher + hash) with reload/keep-mine; conflict handling on save.
- Full-text search of note titles and content per project (SQLite FTS5, migration `0001_notes_fts`).
- Import of Markdown, text, HTML (sanitized) and DOCX (Pandoc, images extracted, original kept in `originals/`); export to Markdown, text, HTML, DOCX (`templates/reference.docx`) and PDF (Chromium print of Pandoc HTML); Pandoc detected automatically.
- Ctrl+N creates a note in the open project; command palette "Create Note" and "Import Document" wired.
- Unit tests for note/folder/project services, history, conflicts, FTS, file names, sanitizer, Pandoc round trips and Markdown round trips (Milkdown headless in jsdom); e2e test creating a project and a note on disk.

### Changed

- Sidebar favourites, breadcrumbs and project pickers now use real projects. Tasks, bookmarks and the vault remain demo data until their phases.

### Known limitations

- Text alignment, internal `[[links]]`, table of contents, Mermaid rendering and image resizing are not available yet (see docs/MARKDOWN-EDITOR.md).
- Empty paragraphs are stored as `<br />` by Milkdown; reference-style links are rewritten as inline links.
- DOCX export drops highlight, underline and colors (reported as a warning).

## [0.1.0] — 2026-11-29 — Phase 1 (Foundation)

### Added

- Electron 45 + electron-vite 6 + React 19 + TypeScript 5.9 project with pnpm 12.
- shadcn/ui preset `b2zAY8NLPO` (Base UI, mist, Inter/Outfit, radius 0.625rem) with Lucide icons; 36 UI components.
- Application shell: collapsible sidebar with favourites and footer (Settings, theme switcher, vault status, version), frameless window with native Windows caption buttons and custom title bar, resizable panels.
- Light / Dark / System themes persisted in `settings.json`, applied before first paint and mirrored to the native frame.
- Settings service (Zod-validated, atomic writes, corruption recovery) and Settings page (General, Appearance, Editor, Security, Storage, Backup, Keyboard Shortcuts, About).
- SQLite via better-sqlite3 13 (prebuilt N-API binaries), Drizzle ORM schemas for 12 tables, bundled migration runner with hash verification, default bookmark categories seeded.
- Typed, validated IPC (`app`, `window`, `settings`, `shell`, `storage`, `system` namespaces) with sender verification and sandboxed preload.
- Security hardening: contextIsolation, sandbox, CSP, navigation/window.open/webview/permission guards, external URL policy, DevTools disabled in production.
- Demo pages with fictional data for Daily Tasks, Projects (grid/list, detail with Overview/Notes/Tasks/Bookmarks), Bookmarks, API Keys and Passwords (locked vault state, masked secrets with timed reveal), including loading, empty, error and confirmation states, context menus, dropdowns, tooltips, toasts.
- Command palette (Ctrl+K) and global shortcuts (Ctrl+, Ctrl+Shift+N, Ctrl+Shift+T, Ctrl+Shift+L).
- Cryptographically secure password generator utility and dialog.
- Interface languages: English and Português (Brasil), switchable in Settings › General (dictionary-based `useT()` hook, `Intl` date formatting per locale).
- Daily Tasks: drag-and-drop reordering (dnd-kit, mouse and keyboard), priority and project pickers in the quick-add bar, inline title editing (double-click or context menu), priority/project submenus in the context menu.
- Unit tests (Vitest, 49) and Electron end-to-end tests (Playwright, 5).
- Documentation set (`README.md`, `AGENTS.md`, `docs/*`).

### Fixed

- Application could hang on quit: the window `closed` handler read `webContents` of a destroyed window, which raised Electron's uncaught-exception dialog and blocked shutdown.

### Known limitations

- All module data is in-memory demo data; persistence arrives per module in Phases 2–5.
- Vault unlock is a demonstration; no encryption yet.
- Pandoc is not installed on the development machine; conversion features are Phase 2.
- Application icons are electron-vite placeholders.
- NSIS installer not yet produced (Phase 7); `build:win` is configured.
