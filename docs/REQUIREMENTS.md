# Requirements

Condensed from the product specification. Items are tracked phase by phase in [ROADMAP.md](ROADMAP.md).

## Platform and stack

- Windows 11 desktop application, offline-first, data stored locally (`app.getPath('userData')` by default, custom directory supported).
- Electron + electron-vite + React + TypeScript (strict) + Vite, React Router (HashRouter), Zustand, pnpm.
- UI: shadcn/ui preset `b2zAY8NLPO`, Tailwind CSS 4, Lucide icons, React Hook Form, TanStack Table, dnd-kit, Zod.
- Editor: Milkdown Crepe (visual), CodeMirror 6 (source), CommonMark + GFM.
- Storage: SQLite (better-sqlite3) + Drizzle ORM + FTS5; Markdown files on disk; JSON settings.
- Security: AES-256-GCM, Argon2id, Electron safeStorage / Windows DPAPI as device-bound complement.
- Conversion: Pandoc (import/export MD, DOCX, TXT, HTML; export PDF) with safe argument passing.
- Tests: Vitest, Playwright. Distribution: electron-builder, NSIS.
- Forbidden: Next.js, NestJS, PostgreSQL, Docker, HTTP servers, REST APIs, telemetry, analytics, cloud storage, external auth.

## UI/UX

- Light, Dark and System themes with persisted preference.
- Collapsible sidebar; resizable panels; custom title bar with native Windows controls.
- Tooltips, context menus, dropdowns, command palette (Ctrl+K), dialogs, toasts, loading/empty/error states, confirmation dialogs, skeletons.
- Keyboard shortcuts and navigation; responsive to window resizing.
- Reuse shadcn/ui components; avoid gradients and oversized spacing.
- Sidebar: Daily Tasks, Projects, Bookmarks, Passwords (passwords and API keys in two tabs), Settings; favourite projects; footer with Settings only (theme in Settings › Appearance, version in Settings › About). Default page: Daily Tasks.

## Functional requirements by module

### Daily Tasks

Three-column board (To do and Doing of the day, Done) with drag and drop between columns, create (title only is enough; new tasks start in To do), edit, delete, duplicate, complete/reopen (Done cards faded and struck through), drag-and-drop reorder inside a column, optional project link shown as the project logo, tasks created from note text, optional priority, scheduled date, filters (project, priority), search, a "To do" backlog status that needs a project, clear completed with confirmation, move the cards of a column (To do or Doing) to another day from its ⋯ menu, unfinished (To do and Doing) tasks from past days carried over to today automatically (on opening Today, at startup and when the day changes) until completed, history, daily progress.

### Projects

Fields: name (required), description, logo, website, repository, color, status (Active/Paused/Completed/Archived), favourite. Create, edit, delete with confirmation, archive, favourite, logo upload, open website/repository externally, search, filter, list view (grid view kept but switched off), quick access to favourites. A project opens on its Notes, below an About band (website and repository shown only when set). Sections: Notes, Tasks, Bookmarks, Media (folders and files anywhere on the computer linked by path, listed on demand and grouped by type: images, videos, audio, PDFs, Office documents and design files only, with thumbnails for images, open/show in folder/copy path), Credentials (vault entries assigned to the project, linked without duplication).

### Notes

Unlimited notes and sub-folders per project stored as real Markdown files. Create, edit, rename, delete, duplicate, favourite, pin, folders, move, reorder, search title and content, import/export, autosave, version history and restore, templates, external change detection without overwriting, restore deleted notes when possible. SQLite stores metadata, relationships and indexes only.

### Markdown editor

Three modes over one document (visual, source, split). Full formatting list (headings 1–6, bold/italic/underline/strikethrough/highlight/colors/sub-superscript/alignment, lists incl. nested and checklists, quotes, rules, links, images, code with highlighting, tables with alignment, footnotes, reference links, emojis, soft/hard breaks, empty paragraphs, escapes, TOC, callouts, collapsible blocks, internal links, YAML front matter, LaTeX, Mermaid). Toolbar, slash commands, Create Task from selection, round-trip safety, unsupported elements never dropped silently. Limitations must be documented in [MARKDOWN-EDITOR.md](MARKDOWN-EDITOR.md).

### Import/export

Local only. Import MD/DOCX/TXT/HTML; export MD/DOCX/TXT/HTML/PDF via Pandoc with `reference.docx`; keep the original imported file; report formatting loss; no shell interpolation.

### Bookmarks

Add by URL with automatic title/favicon/description (fetch + Cheerio, no JavaScript execution, SSRF protections, size/timeout limits, redirect control), manual edit, custom and default categories, favourites, search, filters, reorder, duplicate detection, list view (grid kept but switched off), open externally, local favicon cache.

### API Keys and Passwords

Encrypted records with the documented fields, types, environments and identifier types. Search, filters, temporary reveal with auto-hide, copy with clipboard clearing after 30 s (without overwriting newer clipboard content), multi-line and PEM values, expiry display, secure password generator (CSPRNG, configurable classes, ambiguous exclusion).

### Vault

Master password set on first use; optional PIN only with a device-bound mechanism; manual, automatic, on-lock, on-suspend and inactivity locking; failed-attempt throttling. AES-256-GCM with random data key wrapped by an Argon2id-derived key; random salts, unique nonces, stored auth tags; backups recoverable with the master password alone. Mandatory rules listed in [SECURITY.md](SECURITY.md).

### Search, palette, shortcuts, backup, settings, tray

FTS5 global search over projects, note titles and content, tasks, bookmarks, categories and tags (never credentials). Command palette commands as specified. Shortcuts table in [DEVELOPMENT.md](DEVELOPMENT.md). Manual/automatic backups with retention, integrity validation, WAL-consistent SQLite copy, optional full encryption, safe restore. Settings sections as specified.

## Internationalisation

- Interface languages: English (default) and Português (Brasil), selectable in Settings › General and applied immediately. Every user-facing string goes through the i18n dictionaries.

## Non-functional

- Works after packaging (NSIS installer), not only in development.
- Atomic writes, concurrency control and recovery for files.
- Dependencies: stable, open-source, licence-compatible.
- Documentation and roadmap kept current; features marked done only when implemented and tested.
