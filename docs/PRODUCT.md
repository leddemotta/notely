# Product

## Vision

Notely is a personal workspace for people who run several projects at once and want one offline place for the artefacts that surround them: notes, daily tasks, reference links and the credentials each project needs. It behaves like a native Windows application, keeps every byte on the local disk, and stays usable without an account or a network connection.

## Principles

1. **Local-first.** Data lives under the user's profile (or a directory they choose). No sync, no cloud, no telemetry.
2. **Files you can keep.** Notes are real Markdown files on disk. SQLite stores metadata and search indexes, never the only copy of a note.
3. **Security that is explicit.** API keys and passwords live in an encrypted vault with a master password. Notes and tasks are not encrypted and the interface says so.
4. **Fast, minimal, consistent.** One design system (shadcn/ui preset `b2zAY8NLPO`), keyboard-first navigation, no decorative effects.

## Modules

| Module      | Purpose                                                                                                                                                                                  |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Daily Tasks | Day-by-day kanban board (To do, Doing and Done of each day, with column menus to move a column to another day) with project logos, priorities, progress and history. Default start page. |
| Projects    | Container for notes, tasks, bookmarks and linked credentials. Status, favourites, logo, links.                                                                                           |
| Notes       | Markdown notes per project, folders, visual/source/split editor, versions, import/export.                                                                                                |
| Bookmarks   | Links with automatic metadata and favicons, categories, project links.                                                                                                                   |
| API Keys    | Encrypted development credentials (keys, tokens, PEM material), environments, expiry.                                                                                                    |
| Passwords   | Encrypted logins with a secure generator.                                                                                                                                                |
| Settings    | General, appearance, editor, security, storage, backup, shortcuts, about.                                                                                                                |

## Target user and platform

- Individual developers, designers and makers on Windows 11.
- Single user per machine profile; no multi-user features.
- English interface; other languages after Phase 7.

## Non-goals

- Team collaboration, sharing or sync.
- Browser extensions or mobile apps.
- Replacing a full password manager for all of the user's online accounts; the vault targets project-related credentials.
