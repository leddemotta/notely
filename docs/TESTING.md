# Testing

## Layers

| Layer | Tool | Location | Command |
|---|---|---|---|
| Unit (main/shared, no Electron) | Vitest 5, node environment | `tests/unit/*.test.ts` | `pnpm test` |
| End-to-end (built Electron app) | Playwright 1.65 `_electron` | `tests/e2e/*.spec.ts` | `pnpm test:e2e` (runs `electron-vite build` first) |
| Static | tsc, ESLint, Prettier | — | `pnpm typecheck`, `pnpm lint`, `pnpm format` |

## Current coverage (Phase 1)

| Requirement | Test |
|---|---|
| Database migrations: tables created, idempotent, hash guard, FTS5 available, seeds | `migrations.test.ts` |
| CRUD basics / foreign keys / cascade | `migrations.test.ts` (projects → notes cascade, FK rejection) |
| Theme persistence | `settings-service.test.ts` (write → reload), `theme.test.ts` (resolution, schema), e2e dark-mode restart |
| Settings: atomic writes, corruption recovery, partial recovery, invalid patch rejection, reset | `settings-service.test.ts` |
| IPC validation: untrusted sender, invalid payload, output contract, error envelope | `ipc-handler.test.ts` |
| Unauthorized filesystem access: path traversal guard, data-location validation | `data-paths.test.ts` |
| Atomic file writes | `data-paths.test.ts` |
| External URL policy | `url.test.ts` |
| Password generator (CSPRNG, classes, ambiguous exclusion, no Math.random) | `password-generator.test.ts` |
| Note/folder/project services: directory structure, file naming, rename/move with link rewriting, folder rename, trash/restore/purge, FTS search, save conflicts, version history and restore, external-change adoption | `note-service.test.ts` |
| File name sanitising and unique names | `fs-names.test.ts` |
| Global search: notes FTS with snippets and deleted-note exclusion, projects/tasks/bookmarks, LIKE/FTS escaping, limits | `search.test.ts` |
| Backup: zip content (no logs), automatic schedule + retention, staged restore + safety backup, unsafe archive rejection; data directory relocation | `backup.test.ts` |
| Templates: localized built-ins, user template save/delete, read-only built-ins, traversal refusal, placeholder rendering | `templates.test.ts` |
| Vault: Argon2id/AES-GCM round trip and tamper detection, throttling, setup/unlock/lock, list without secrets, reveal on demand, update keeping the secret, master password change, device-bound PIN, auto-lock + clipboard clearing, encrypted backup restore, no plaintext on disk, recovery key format and loose typing, recovery with the key (new password, credentials kept, old key invalid after replacement), reset with an encrypted copy that restores with the old password | `vault.test.ts` |
| Bookmarks: SSRF address blocking, unsafe URL rejection, URL normalisation, duplicates, categories, favorites, reorder, delete | `bookmarks.test.ts` |
| Task service: per-day ordering, toggle with `completedAt`, relation validation, reorder/duplicate/delete, move pending, carry-over to today, clear completed, summary and day history | `task-service.test.ts` |
| HTML sanitiser, Markdown/text import, DOCX export then import round trip, HTML import/export (skipped when Pandoc is absent) | `conversion.test.ts` |
| Project media: extension classification and thumbnail eligibility, linking folders/files (normalisation, duplicates, unsafe/missing paths, kind mismatch), recursive scan with hidden/tooling folders skipped, non-recursive and single-file sources, file limit + truncation flag, `resolveFile` traversal rejection, cascade on project delete | `media.test.ts` |
| Markdown round trip through the editor's parser/serializer (Milkdown headless in jsdom): CommonMark/GFM corpus, Notely inline extensions, stability, unsupported blocks preserved | `markdown-roundtrip.test.ts` + `tests/fixtures/markdown/full-document.md` |
| Application startup, hardened renderer, data directories + SQLite file, navigation, vault locked state, command palette, project + note creation with the Markdown file on disk and rename, task creation/completion surviving a restart, bookmark persistence, vault creation + recovery key dialog + encrypted storage + unlock after restart + Ctrl+Shift+L + recovery with the key + reset, password eye toggle, global search in the palette, note from template, full backup, theme persistence across restart | `tests/e2e/app.spec.ts` |

153 unit tests and 22 e2e tests (including the accessibility audit, now covering the project Media tab) pass on Windows 11 (see CHANGELOG).

## Running

```bash
pnpm test                 # unit
pnpm test:watch
pnpm test:e2e             # builds out/ then launches Electron with an isolated NOTELY_USER_DATA
pnpm exec playwright test --reporter=line
```

E2E runs use a temporary data directory per run, so the developer's real data is never touched. Screenshots are written to `test-results/`.

## Planned (later phases)

- DOCX fixtures exported from Google Docs (the current round trip uses Pandoc-generated documents).
- Autosave timing and the external-change banner in e2e.
- Encryption/decryption, wrong master password, vault locking, credential isolation.
- Backup integrity and restoration.
- Windows installer smoke test (install → launch → data preserved after update).

## Accessibility audit

`tests/e2e/a11y.spec.ts` runs axe-core (WCAG 2.1 A/AA, legacy mode because Electron cannot open the helper page axe uses) on Daily Tasks, Projects, the project page (notes and credentials tabs), Bookmarks, vault set-up, every main Settings section and the command palette, in light and dark themes. A second test opens a note that uses every editor element (headings, inline marks, all text and background colors, lists, checklist, quote, code block, table, rule) with the floating selection toolbar open, in both themes. Serious or critical violations fail the test. Animated toasts are excluded.

## Installer validation (manual, Phase 7)

1. `pnpm build:win`.
2. Seed a data folder with the dev build (project, note from template, task, vault with one API key).
3. Silent install: `notely-<old>-setup.exe /S /D=<folder>`; run the installed `Notely.exe` with `NOTELY_USER_DATA=<data>` and `NOTELY_AUTOQUIT_MS=7000`; the log must show `Smoke check {"renderedElements": >0}`.
4. Build the new version and install it over the same folder; run the smoke check again and compare row counts (projects, notes, tasks, vault entries, migrations).
5. Silent uninstall (`Uninstall Notely.exe /S`); the data folder must be untouched.

## Performance notes

Measured on the development machine with the built app (fresh data folder, 3 runs):

| Measurement | Result |
| --- | --- |
| Main process ready (database, migrations, 97 IPC handlers) after start | about 65 ms |
| Launch to Daily Tasks visible | 1.2–1.3 s |
| Create a project and open its Notes tab (editor chunk loaded on demand) | about 0.85 s |
| Initial renderer bundle | 2.5 MB (was 6.3 MB before splitting) |
| Notes workspace chunk (Milkdown, CodeMirror), loaded on demand | 3.8 MB |
