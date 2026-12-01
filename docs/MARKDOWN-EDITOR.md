# Markdown Editor

Status: **implemented in Phase 2** (validated on Milkdown Crepe 7.23 + CodeMirror 6). The table below records what was verified by the round-trip tests (`tests/unit/markdown-roundtrip.test.ts`), the DOCX tests (`tests/unit/conversion.test.ts`) and manual checks in the running app.

## Architecture

- One document: the Markdown string on disk is the source of truth. The renderer holds the current text (`contentRef`) and the hash the file had when it was loaded (`baseHash`).
- **Visual mode** — Milkdown Crepe (`src/renderer/src/components/editor/crepe-editor.tsx`) with the CommonMark + GFM presets, Crepe's block handle, slash menu, floating toolbar, image block, table block, LaTeX (KaTeX) and code blocks (CodeMirror inside).
- **Source mode** — CodeMirror 6 (`source-editor.tsx`) with Markdown + fenced-code languages, line numbers, word wrap, search panel (Ctrl+F) and replace (Ctrl+H), `Ctrl+S` save.
- **Split mode** — both side by side (resizable). Edits in the source replace the visual document (`replaceAll`); edits in the visual editor update the source text. The visual editor is remounted with the current text when switching modes so nothing is lost.
- **Fixed toolbar** (`editor-toolbar.tsx`): undo/redo, heading selector, bold, italic, underline, strikethrough, highlight, superscript, subscript, text color, background color, clear formatting, bulleted/numbered/check lists, indent/outdent, blockquote, inline code, code block, table, image, link, horizontal rule. Crepe's own floating toolbar stays available on text selection.
- **Autosave** (`note-editor.tsx`): debounced by `editor.autosaveIntervalMs`; `Ctrl+S` saves immediately; pending changes are flushed when the note is closed. The status bar shows saved time, word and character counts and the mode switch.
- **Conflicts**: `notes:save` sends the base hash; if the file changed on disk since it was loaded, the main process answers `conflict` with the disk content and the UI asks to reload or overwrite. The file watcher (`note-watcher.ts`) also shows a banner as soon as a file is modified or deleted outside Notely.
- **Versions**: snapshots in `history/{noteId}/` on manual saves, imports and restores; autosaves snapshot at most every 2 minutes; 100 versions per note are kept. The history dialog previews and restores any version (the current content is snapshotted first).
- **Images**: pasted/dropped/picked images are stored in `projects/{id}/assets/` through `assets:save`; the Markdown keeps a note-relative path (`../assets/x.png`) and the renderer displays it through the `notely-asset://` protocol. Moving a note to another folder rewrites relative links.

## Feature matrix (validated)

| Feature | Result | Notes |
|---|---|---|
| Paragraphs, H1–H6, bold, italic, bold+italic, strikethrough, inline code, code blocks (+ syntax highlighting), links, images, ordered/unordered/nested lists, blockquotes (nested), horizontal rules, hard/soft breaks, escapes | ✅ native | Round-trip stable |
| Interactive checklists, nested checklists | ✅ native | GFM task lists; toolbar "Checklist" wraps the selection |
| Tables, column alignment, insert/remove rows and columns, cell selection, Tab navigation | ✅ native | Crepe table block (hover toolbar) |
| Footnotes | ✅ native | GFM footnotes |
| Empty paragraphs | ✅ | Milkdown serialises an empty paragraph as `<br />` so it survives the round trip; other viewers show a blank line |
| Underline | ✅ extension | `<u>…</u>` (inline HTML); Ctrl+U |
| Highlight | ✅ extension | `==text==` (Obsidian/Typora convention), `<mark>` also parsed; Ctrl+Shift+H |
| Superscript / subscript | ✅ extension | `<sup>`, `<sub>` |
| Text color / background color | ✅ extension | `<span style="color:…">` / `<span style="background-color:…">`; palette in the toolbar |
| Emojis | ⚠️ | Typed/pasted Unicode emojis work; `:shortcode:` autocompletion not included |
| Reference links | ⚠️ converted | Parsed correctly but serialised as inline links (`[text](url)`); the link is never lost |
| YAML front matter | ⚠️ preserved as text | Shown at the top of the document; no properties panel yet |
| LaTeX | ✅ | `$…$` and `$$…$$` via Crepe's LaTeX feature (KaTeX) |
| Callouts (`> [!NOTE]`) | ⚠️ preserved | Kept as a blockquote with the marker; no special rendering yet |
| Collapsible blocks (`<details>`) | ⚠️ preserved | Kept as raw HTML block; not editable visually |
| Mermaid diagrams | ⚠️ preserved | ` ```mermaid ` blocks are editable code; no live rendering yet |
| Internal note links `[[Note]]` | ❌ not yet | Planned with global search (Phase 6) |
| Table of contents | ❌ not yet | Planned with templates (Phase 6) |
| Text alignment | ❌ not yet | Markdown has no portable representation; an HTML block extension is planned |

Behaviour: undo/redo, clear formatting (toolbar), copy/paste (Crepe clipboard plugin; paste as plain text with Ctrl+Shift+V handled by Chromium), multi-paragraph selection, keyboard shortcuts, block drag and drop (Crepe block handle), image drag/drop and upload, search and replace (source/split view), word/character count, spellcheck (Chromium, follows the setting), focus mode (the editor covers the whole window, text kept at a 44rem measure; Esc or the header button leaves it), autosave with save status, context menu (Crepe + browser), correct paragraph spacing — all available. Image resizing in the visual editor is not implemented (Crepe image block has no resize handle); width can be set in the source.

## Compatibility notes

- Everything marked "extension" is inline HTML or the `==` convention; GitHub, Obsidian and most Markdown viewers display it, but editors without HTML support show the tags literally.
- DOCX export (Pandoc, `reference.docx` in `templates/`) keeps headings, paragraphs, emphasis, lists, checklists (as plain lists), tables, images, links and quotes. Highlight, underline, colors, callouts and collapsible blocks are not preserved and the export reports a warning. DOCX import keeps the original file in `originals/`, extracts images into `assets/`, and reports Pandoc's warnings; some Google Docs formatting (e.g. text boxes, drawings) arrives as plain text or raw HTML.
- PDF export renders Pandoc's standalone HTML in a hidden Chromium window (`printToPDF`), so no LaTeX installation is needed.

## Slash menu and tasks

Crepe's slash menu (`/`) contains the standard blocks (headings, lists, checklist, quote, divider, code block, image, table, LaTeX). Notely adds a **Create task** entry: the selected text (or the current block) becomes a task in Daily Tasks linked to the project. Checklist items in notes are not synchronised with tasks (by design for this phase).

## Round-trip policy

- Unknown or unsupported blocks must survive Visual → Markdown unchanged. The fixture `tests/fixtures/markdown/full-document.md` covers every supported element plus `<details>`, callouts, LaTeX and footnotes; the test asserts stability (`serialize(parse(serialize(parse(x)))) === serialize(parse(x))`) and that unsupported constructs are still present.
- The DOCX round trip (`markdown → docx → markdown`) is tested when Pandoc is available and documents the expected losses above.
