# Development

## Prerequisites

- Windows 11, Node.js 22+, pnpm 12+ (`packageManager` is pinned in `package.json`).
- No C++ toolchain: better-sqlite3 13 ships N-API prebuilds inside the npm package (`prebuilds/win32-x64.node`), which work for Node and Electron alike. `electron-builder` runs with `npmRebuild: false`.
- pnpm 12 blocks dependency build scripts by default; `pnpm-workspace.yaml` → `allowBuilds` approves `electron`, `esbuild` and `electron-winstaller`.
- Pandoc for DOCX/HTML/PDF conversion: `winget install --id JohnMacFarlane.Pandoc -e` (installs to `%LOCALAPPDATA%\Pandoc`). The conversion service looks on PATH and in the usual install folders and disables those formats when Pandoc is missing.

## Setup

```bash
pnpm install
pnpm dev
```

`pnpm dev` starts electron-vite with HMR for the renderer and auto-restart for main/preload. The dev renderer is served from `http://localhost:5173` and is the only origin accepted by the IPC sender check in development.

## Project layout

See [ARCHITECTURE.md](ARCHITECTURE.md). Path aliases:

| Alias      | Target             | Available in                   |
| ---------- | ------------------ | ------------------------------ |
| `@/`       | `src/renderer/src` | renderer, tests                |
| `@shared/` | `src/shared`       | main, preload, renderer, tests |
| `@main/`   | `src/main`         | main, tests                    |

## Conventions

- TypeScript strict, no `any`, English names, kebab-case files.
- Prettier (`.prettierrc.yaml`): no semicolons, single quotes, 100 columns, Tailwind class sorting.
- ESLint: `@electron-toolkit` configs + React hooks/refresh rules. Generated shadcn files are exempt from a few rules (see `eslint.config.mjs`).
- Validate every boundary with Zod: IPC inputs/outputs, settings file, forms.
- Renderer never imports from `src/main`.
- Main-process services take paths/options as constructor arguments so they can be unit-tested without Electron.

## Common tasks

| Task                         | How                                                                                                                                                                                          |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add a UI component           | `pnpm dlx shadcn@4.23.1 add <name>` (writes to `src/renderer/src/components/ui`)                                                                                                             |
| Add an IPC channel           | `ipcContracts` → `register.ts` → preload method → renderer call → test                                                                                                                       |
| Change the schema            | edit `src/main/database/schemas` → `pnpm db:generate` → test → commit SQL                                                                                                                    |
| Add a setting                | extend `settingsSchema` (with a default) → UI in `modules/settings/settings-sections.tsx`                                                                                                    |
| Add an editor mark/extension | `src/renderer/src/components/editor/milkdown-extensions.ts` (remark transform + `$markSchema` + command) → toolbar button → round-trip test                                                  |
| Add a note operation         | `NoteService` → contract + handler → `notes-store` → `note-tree` / `note-editor`                                                                                                             |
| Add a page                   | component under `modules/<feature>/` → route in `routes/router.tsx` → nav item in `@shared/constants/app.ts`                                                                                 |
| Add UI text                  | add the key to `src/renderer/src/i18n/en.ts` **and** `pt-BR.ts` (the type forces completeness; `tests/unit/i18n.test.ts` checks placeholders) → use `const t = useT()` → `t('key', { var })` |

## Keyboard shortcuts

| Shortcut                 | Action                         | Scope  | Status                                                                    |
| ------------------------ | ------------------------------ | ------ | ------------------------------------------------------------------------- |
| Ctrl+K                   | Command palette                | global | active                                                                    |
| Ctrl+N                   | New note (in the open project) | global | active                                                                    |
| Ctrl+Shift+N             | New project                    | global | active (demo dialog)                                                      |
| Ctrl+Shift+T             | New task                       | global | active (focuses quick add)                                                |
| Ctrl+S                   | Save                           | editor | active                                                                    |
| Ctrl+B / Ctrl+I / Ctrl+U | Bold / Italic / Underline      | editor | active                                                                    |
| Ctrl+Z / Ctrl+Shift+Z    | Undo / Redo                    | editor | active                                                                    |
| Ctrl+F / Ctrl+H          | Find / Find and replace        | editor | active in source/split view (the visual view switches to split)           |
| Ctrl+= / Ctrl+- / Ctrl+0 | Editor zoom in / out / reset   | editor | active (also Ctrl+wheel over the text)                                    |
| Esc                      | Leave focus mode               | editor | active (an open dialog, menu, slash menu or search panel takes Esc first) |
| Ctrl+Shift+L             | Lock vault                     | global | active (demo lock state)                                                  |
| Ctrl+,                   | Settings                       | global | active                                                                    |

Global shortcuts are handled in `hooks/use-global-shortcuts.ts`; editor shortcuts will be bound inside the editor component so the two sets never overlap. The shadcn sidebar's Ctrl+B binding was removed to avoid the conflict with Bold.

## Packaging

```bash
pnpm build:unpack   # release/win-unpacked for a quick check
pnpm build:win      # release/notely-0.1.0-setup.exe (NSIS, per-user, custom install dir)
```

`electron-builder.yml` excludes sources, tests and docs, unpacks `**/*.node` from asar and sets `appId: com.ledssoft.notely`. Icons are the electron-vite placeholders in `build/` until a Notely icon is provided.

## Troubleshooting

- _`ERR_PNPM_IGNORED_BUILDS`_ — run `pnpm approve-builds --all -y` or check `pnpm-workspace.yaml`.
- _Electron binary missing_ — `pnpm install` again; the `postinstall` script (`install-electron`) downloads it.
- _IPC call returns `UNAUTHORIZED_SENDER`_ — the renderer was loaded from an unexpected origin; only the dev server URL or `out/renderer/index.html` are accepted.
- _Theme does not match the frame_ — frame colors come from `THEME_FRAME_COLORS`; keep them in sync with `globals.css`.
- _Playwright cannot close the app_ — make sure nothing calls `event.preventDefault()` in `will-quit`.
