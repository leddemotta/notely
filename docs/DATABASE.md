# Database

SQLite file: `<data root>/database/notely.sqlite` (WAL mode, `foreign_keys = ON`, `busy_timeout = 5000`, `synchronous = NORMAL`). Driver: better-sqlite3 13 (bundled SQLite 3.54 with FTS5). ORM: Drizzle.

The database holds **metadata, relationships and indexes**. Note content lives in Markdown files; credentials live in the encrypted vault. It never contains decrypted secrets.

## Tables (migration `0000`)

| Table               | Purpose                                                                                         | Notes                                                                                                                                                                                                                                                        |
| ------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `projects`          | Project records                                                                                 | `status` enum active/paused/completed/archived, `is_favorite`, `logo_path` relative to the project dir                                                                                                                                                       |
| `folders`           | Note folders, nested via `parent_id`                                                            | cascade on project and parent delete                                                                                                                                                                                                                         |
| `notes`             | Note metadata                                                                                   | `file_path` relative to `projects/{id}/notes`, unique per project; `content_hash` for external-change detection; `deleted_at` for soft delete/restore                                                                                                        |
| `note_versions`     | Snapshots in `history/`                                                                         | reason: autosave/manual/import/restore/external                                                                                                                                                                                                              |
| `tags`, `note_tags` | Tagging                                                                                         | composite PK on `note_tags`                                                                                                                                                                                                                                  |
| `tasks`             | Daily tasks                                                                                     | `scheduled_date` as `YYYY-MM-DD`, priority low/medium/high or null, status pending (Doing)/todo (To do, project only)/completed, optional `project_id`/`note_id`; quick task timer `quick_minutes`, `timer_ends_at`, `timer_remaining_ms` (migration `0004`) |
| `categories`        | Bookmark categories                                                                             | 15 defaults seeded idempotently (`is_default = 1`)                                                                                                                                                                                                           |
| `bookmarks`         | Links                                                                                           | `favicon_path` relative to `bookmarks/favicons`                                                                                                                                                                                                              |
| `media_sources`     | Folders/files anywhere on disk linked to a project (Media tab)                                  | absolute `path` (unique per project), optional `label`, `kind` folder/file, `recursive`; cascade on project delete; migration `0002_media_sources`. Files are never copied or indexed                                                                        |
| `task_attachments`  | Images attached to tasks                                                                        | `task_id` (cascade), generated `file_name`, `original_name`, `mime_type`, `size_bytes`, `sort_order`; files in `attachments/tasks/{taskId}/`; migration `0005_curious_unus`                                                                                  |
| `entity_tags`       | Tags of tasks, projects and bookmarks (the shared `tags` list)                                  | `entity_type` task/project/bookmark, `entity_id` (no FK: cleaned by the services and a startup sweep), `tag_id` (cascade); vault tags live in the encrypted record; migration `0005_curious_unus`                                                            |
| `vault_entries`     | **Non-sensitive pointer** to an encrypted record                                                | id, kind (api_key/password), project link, timestamps. Names/secrets are only in `vault/credentials.enc`                                                                                                                                                     |
| `settings`          | Internal key/value state (JSON values)                                                          | user preferences are in `settings/settings.json`                                                                                                                                                                                                             |
| `activity_log`      | Audit trail of non-sensitive actions                                                            | never stores credential data                                                                                                                                                                                                                                 |
| `notes_fts`         | FTS5 virtual table (`note_id`, `project_id`, `title`, `content`) maintained by the note service | migration `0001_notes_fts`; soft-deleted notes are removed from it                                                                                                                                                                                           |
| `notely_migrations` | Applied migration tags + SHA-256                                                                | managed by the migrator                                                                                                                                                                                                                                      |

Conventions: ids are UUID strings; timestamps are integer milliseconds; booleans are integers; `updated_at` is maintained by Drizzle's `$onUpdateFn`.

## Deletion behaviour

| Deleting…      | Effect                                                                                                                                                                                                                  |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Project        | cascades to folders, notes, note versions, note tags; tasks/bookmarks/vault entries keep their rows with `project_id = NULL`; the project directory is moved to `trash/projects/`; note history directories are removed |
| Folder         | notes inside the subtree are soft-deleted (restorable), child folder rows are removed and the directory is moved to `trash/folders/`                                                                                    |
| Note           | soft delete (`deleted_at`) moves the file to `trash/notes/{id}.md` and drops it from `notes_fts`; restore moves it back; purge removes the file, the history and the row                                                |
| Category / tag | bookmarks/notes keep their rows, link set to NULL / removed                                                                                                                                                             |
| Vault entry    | the encrypted record is removed from `credentials.enc`; the pointer row is deleted                                                                                                                                      |

## Migrations

1. Edit `src/main/database/schemas/*.ts`.
2. `pnpm db:generate` → new `NNNN_<name>.sql` + updated `meta/_journal.json` in `src/main/database/migrations/`.
3. The migrator (`src/main/database/migrator.ts`) bundles those files at build time (`import.meta.glob`), applies pending ones inside transactions and records tag + content hash. A changed hash of an already applied migration aborts startup to prevent silent divergence.
4. Never modify an applied migration; add a new one.

Tests: `tests/unit/migrations.test.ts` (tables, idempotence, hash guard, foreign keys, cascade, seed, FTS5 availability).

## Planned additions

- FTS5 tables for projects, tasks, bookmarks, categories and tags for the global search (Phase 6); `notes_fts` already exists.
- Backup metadata table (Phase 6).
