# Notely

Local-first desktop workspace for Windows: projects, Markdown notes, daily tasks, bookmarks, project media, API keys and passwords. Everything is stored on the user's computer. No accounts, no servers, no telemetry.

|          |                                                                                                                                                                  |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product  | Notely                                                                                                                                                           |
| Author   | Leds Soft                                                                                                                                                        |
| Version  | 1.19.0 (all 18 phases complete + automatic updates)                                                                                                              |
| Platform | Windows 11 (x64)                                                                                                                                                 |
| Stack    | Electron 45 · electron-vite 6 · React 19 · TypeScript 5.9 · Tailwind CSS 4 · shadcn/ui (Base UI) · Zustand · React Router 8 · better-sqlite3 · Drizzle ORM · Zod |

## Status

Phases 1 to 3 are complete: application shell, themes, English/Portuguese interface, settings, SQLite + Drizzle, hardened IPC, real projects and notes (Markdown files on disk, Milkdown Crepe + CodeMirror editor, autosave, version history, Pandoc import/export) persisted Daily Tasks (drag and drop, priorities, history, tasks from notes) Bookmarks (automatic title/description/favicon retrieval, categories, favorites) and the encrypted vault for API keys and passwords (Argon2id + AES-256-GCM, optional Windows-bound PIN, auto-lock, clipboard protection, encrypted backup), global search, customizable shortcuts, system tray, full backups with restore, data directory relocation and note templates. No demonstration data remains. See [docs/ROADMAP.md](docs/ROADMAP.md).

## Quick start

```bash
pnpm install          # downloads Electron; better-sqlite3 ships prebuilt binaries (no compiler needed)
pnpm dev              # electron-vite dev server with HMR
pnpm test             # unit tests (Vitest)
pnpm test:e2e         # builds, then runs Playwright smoke tests against the built app
pnpm build:win        # NSIS installer in release/
```

Requirements: Node.js 22+, pnpm 12+. Pandoc (`winget install JohnMacFarlane.Pandoc`) enables DOCX/HTML/PDF import and export; without it Markdown and text still work.

## Scripts

| Script                                 | Purpose                                           |
| -------------------------------------- | ------------------------------------------------- |
| `pnpm dev`                             | Run in development mode                           |
| `pnpm start`                           | Preview the production build                      |
| `pnpm build`                           | Type-check and build `out/`                       |
| `pnpm build:unpack` / `pnpm build:win` | Package with electron-builder (`release/`)        |
| `pnpm typecheck`                       | `tsc` for main/preload/shared and renderer        |
| `pnpm lint` / `pnpm format`            | ESLint / Prettier                                 |
| `pnpm test` / `pnpm test:watch`        | Vitest unit tests                                 |
| `pnpm test:e2e`                        | Playwright + Electron end-to-end tests            |
| `pnpm db:generate`                     | Generate a SQL migration from the Drizzle schemas |

## Documentation

- [docs/PRODUCT.md](docs/PRODUCT.md) — what Notely is and who it is for
- [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) — functional and non-functional requirements
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — processes, IPC contracts, folder structure
- [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md) — shadcn preset, tokens, UI conventions
- [docs/DATABASE.md](docs/DATABASE.md) — schema, migrations, deletion rules
- [docs/MARKDOWN-EDITOR.md](docs/MARKDOWN-EDITOR.md) — editor plan and compatibility notes
- [docs/SECURITY.md](docs/SECURITY.md) — threat model, vault design, hardening checklist
- [docs/MCP.md](docs/MCP.md) — connecting AI agents (Claude Code, Claude Desktop) over MCP
- [docs/STORAGE.md](docs/STORAGE.md) — data directory layout and file rules
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) — setup, conventions, troubleshooting
- [docs/TESTING.md](docs/TESTING.md) — test strategy and how to run it
- [docs/ROADMAP.md](docs/ROADMAP.md) — persistent development checklist
- [docs/CHANGELOG.md](docs/CHANGELOG.md) — changes per version
- [AGENTS.md](AGENTS.md) — instructions for AI coding agents working on this repository

## Installing

Run `pnpm build:win` to produce `release/notely-<version>-setup.exe` (NSIS, per-user, installation folder can be changed). The installer is not code-signed, so Windows SmartScreen may ask for confirmation. Uninstalling keeps your data (`%APPDATA%\notely` or the folder chosen in Settings › Storage); remove it manually if you want a clean slate.

Third-party licences: [docs/THIRD-PARTY-LICENSES.md](docs/THIRD-PARTY-LICENSES.md).

## Releasing an update

1. Bump `version` in `package.json` and add the entry to `docs/CHANGELOG.md`.
2. Commit, then tag and push: `git tag v1.2.0 && git push origin main --tags`.
3. The Release workflow builds `notely-<version>-setup.exe` and publishes it with `latest.yml` on GitHub Releases. Installed copies offer the update at their next check (Settings › About › Updates).

Downloads: https://github.com/leddemotta/notely/releases
