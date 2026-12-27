# AGENTS.md — working on Notely

Guidance for AI coding agents (and humans) contributing to this repository.

## Ground rules

- Windows-only Electron desktop app, local-first. Never add servers, REST APIs, telemetry, analytics, cloud storage or external auth.
  - The one approved exception is the **local MCP endpoint for AI agents** (`src/main/services/mcp/`, see `docs/MCP.md`): a Windows named pipe (never a TCP/HTTP port), off by default (`settings.mcp.enabled`), token challenge–response on every connection, tools that go through the existing services only. The vault, settings, backups, the data folder and the shell must never be exposed through it, and the token never reaches the renderer or the logs. Files outside Notely are reachable only in the folders linked in a project's Media tab, and only to list and rename them in place (`list_media`, `rename_media`): never read, move, delete or overwrite.
- Renderer ↔ main communication goes only through the typed IPC contracts in `src/shared/ipc/contracts.ts` and the preload bridge in `src/preload/index.ts`. Never expose `ipcRenderer`, Node or the filesystem to the renderer.
- Encryption, database and filesystem access live in the main process only.
- Secrets never go to logs, Zustand stores, LocalStorage, crash reports or the FTS index.
- TypeScript strict mode, no `any`, English identifiers, Zod for every boundary.
- Use shadcn/ui components from `src/renderer/src/components/ui` (Base UI variants: compose with the `render` prop, not `asChild`). Do not hand-roll components that already exist there.
- Keep the approved visual preset (`b2zAY8NLPO`) intact: tokens live in `src/renderer/src/styles/globals.css`; see `docs/DESIGN-SYSTEM.md`.
- Do not add features outside the current phase without approval. The phase checklist is `docs/ROADMAP.md`; tick items only after they are implemented and tested.

## Repository map

```
src/main      Electron main process (database, services, security, ipc, window)
src/preload   contextBridge API (`window.notely`)
src/renderer  React UI (modules, components, stores, hooks, routes)
src/shared    Code shared by all processes: constants, Zod schemas, IPC contracts, pure utils
tests/unit    Vitest (node environment, no Electron)
tests/e2e     Playwright driving the built Electron app
docs/         Living documentation (keep updated with every phase)
```

## Workflow

1. `pnpm install` (Electron is downloaded; better-sqlite3 uses bundled N-API prebuilds).
2. Change schemas in `src/main/database/schemas/*` → `pnpm db:generate` → commit the generated SQL in `src/main/database/migrations/`. Never edit an applied migration; add a new one.
3. New IPC channel: add it to `ipcContracts` (input/output Zod schemas) → implement in `src/main/ipc/register.ts` → expose a method in the preload → consume in the renderer. Tests in `tests/unit/ipc-handler.test.ts`.
4. Before finishing: `pnpm typecheck && pnpm lint && pnpm test && pnpm test:e2e`.
5. Update `docs/ROADMAP.md`, `docs/CHANGELOG.md` and the affected docs.

## Conventions

- File names: kebab-case. Components: PascalCase exports in kebab-case files. One module per feature under `src/renderer/src/modules/<feature>/`.
- Prettier: no semicolons, single quotes, width 100. Run `pnpm format`.
- Main-process modules that are unit-tested must not import `electron` at module top (type-only imports are fine).
- Timestamps in SQLite are integer milliseconds (`timestamp_ms`), booleans are integers, ids are UUID strings.
- Demo data (`src/renderer/src/lib/demo-data.ts`) must stay fictional: no real hosts, people or credentials. Projects and notes are real (IPC-backed) since Phase 2; only tasks, bookmarks and the vault are still demo.
- Notes are Markdown files on disk; never make SQLite the only copy of note content. All path handling goes through `NotePaths`.
- Editor code lives in `src/renderer/src/components/editor/`; validate parser/serializer changes with `tests/unit/markdown-roundtrip.test.ts`.
