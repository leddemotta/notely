# Storage

## Data root

Default: `app.getPath('userData')` → `%APPDATA%\notely`. A custom directory can be configured (Phase 6); its location is recorded in `<userData>\data-location.json` (`{ "root": "D:\\Notely" }`). If the custom directory is unavailable at startup, Notely falls back to the default and logs a warning. Tests and advanced users can override the root with the `NOTELY_USER_DATA` environment variable.

## Layout

```
<data root>/
├── database/
│   └── notely.sqlite        (+ -wal / -shm while open)
├── projects/
│   └── {projectId}/         stable UUID, never renamed when the project is renamed
│       ├── logo/
│       ├── notes/           Markdown files (source of truth for note content)
│       ├── assets/          images and attachments referenced by notes
│       └── originals/       imported documents kept unchanged
├── vault/
│   ├── credentials.enc      encrypted records (metadata and secret sealed separately)
│   ├── keyring.enc          wrapped data key + KDF parameters
│   └── pin.enc              optional: PIN-wrapped data key protected by Windows DPAPI
├── bookmarks/
│   └── favicons/
├── templates/               reusable note templates (Markdown)
├── history/                 note version snapshots ({noteId}/{timestamp}.md)
├── backups/                 default backup location (notely-backup-YYYYMMDD-HHmmss[-auto|-pre-restore].zip)
├── .restore-pending/        staged restore, applied on the next start (transient)
├── settings/
│   └── settings.json        user preferences (theme, window, editor, security, backup)
├── logs/
│   └── notely.log           main-process log (rotated at 2 MB)
├── attachments/
│   └── tasks/{taskId}/      images attached to tasks ({uuid}.{ext}, backed up)
└── trash/
    ├── projects/            deleted project directories ({id}-{timestamp})
    ├── folders/             deleted note folders ({id}-{timestamp})
    └── notes/               soft-deleted notes ({noteId}.md), restorable from the UI
```

All directories are created at startup (`ensureDataDirectories`). Chromium also writes its own profile files to `userData`; they are not part of Notely's data model.

## What goes where

| Store                  | Content                                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SQLite                 | projects, note metadata, folders, tasks, bookmarks, categories, tags, relationships, search indexes, vault entry pointers, internal state, activity log |
| File system            | Markdown documents, logos, images, attachments, imported originals, favicons, note history, backups, logs                                               |
| Encrypted vault        | API keys, tokens, private keys, passwords, login identifiers, sensitive credential metadata                                                             |
| JSON (`settings.json`) | application, theme, window, editor, security and backup preferences                                                                                     |

## File rules

- **Atomic writes**: every JSON/Markdown write goes through `writeFileAtomic` (temp file in the same directory → fsync → rename). A crash never leaves a half-written file.
- **Serialized writes**: `SettingsService` queues writes so concurrent updates cannot interleave.
- **Corruption recovery**: an unreadable `settings.json` is renamed to `settings.json.corrupt-<timestamp>` and defaults are restored; valid sections are kept.
- **SQLite**: WAL mode; backups and data-directory moves use the online backup API (`db.backup()`) so WAL content is included consistently.
- **Path safety**: file paths stored in the database are relative to their module directory; absolute paths are rebuilt with the current data root, and `isInsideDirectory` rejects anything escaping it.
- **External edits** to Markdown files are detected by a `chokidar` watcher on `projects/*/notes` plus a content-hash check on every save; Notely never overwrites a file that changed on disk without asking (reload / keep mine).
- **General project**: the built-in project for notes outside any project lives at `projects/00000000-0000-4000-8000-000000000001/` (fixed id, `src/shared/constants/projects.ts`). It is re-created on startup when missing and can never be deleted, renamed or archived.
- **Notes**: `projects/{id}/notes/<folders>/<Title>.md`. Folder and file names derive from the user's titles (`toSafeName`), duplicates get ` (2)`, renames rename the file, moves rewrite relative links. The database keeps `file_path` relative to `notes/`.
- **Assets**: images pasted into notes go to `projects/{id}/assets/` and are referenced with note-relative paths; DOCX imports extract media to `assets/{uuid}/`. Imported originals are copied to `originals/`.
- **History**: `history/{noteId}/{timestamp}-{reason}.md`, up to 100 versions per note; autosave snapshots are coalesced to one every 2 minutes.
- **Templates**: `templates/reference.docx` is generated from Pandoc's default on the first DOCX export and can be customised.

## Settings schema (v1)

See `src/shared/schemas/settings.ts`. Sections: `general`, `appearance`, `editor`, `security`, `backup`, `window`. Unknown or invalid fields fall back to defaults; `version` allows future migrations of the file format.
