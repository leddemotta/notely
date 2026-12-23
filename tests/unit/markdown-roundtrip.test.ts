// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Editor, defaultValueCtx, editorViewCtx, rootCtx } from '@milkdown/kit/core'
import { commonmark } from '@milkdown/kit/preset/commonmark'
import { gfm } from '@milkdown/kit/preset/gfm'
import { AllSelection, TextSelection } from '@milkdown/kit/prose/state'
import { callCommand, getMarkdown } from '@milkdown/kit/utils'
import {
  activeListKind,
  clearFormattingCommand,
  notelyExtensions
} from '@/components/editor/milkdown-extensions'
import {
  customizeSelectionToolbar,
  type SelectionToolbarBuilder
} from '@/components/editor/selection-toolbar'
import { insertVideoCommand } from '@/components/editor/video-block'
import { RESERVED_KEYS, SHORTCUTS } from '@/lib/shortcuts'

/**
 * Round-trip tests: Markdown -> ProseMirror document -> Markdown through the same parser and
 * serializer the editor uses (CommonMark + GFM + Notely extensions), headless in jsdom.
 */

let editor: Editor | null = null

async function roundTrip(markdown: string): Promise<string> {
  if (editor) {
    await editor.destroy()
    editor = null
  }
  const root = document.createElement('div')
  document.body.appendChild(root)
  editor = await Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, root)
      ctx.set(defaultValueCtx, markdown)
    })
    .use(commonmark)
    .use(gfm)
    .use(notelyExtensions)
    .create()
  const output = editor.action(getMarkdown())
  return output
}

/** Normalises cosmetic differences the serializer is allowed to make. */
function normalize(markdown: string): string {
  return markdown
    .replace(/\r\n/g, '\n')
    .replace(/^\s*[-+]\s/gm, '* ')
    .replace(/\*\*\*(.+?)\*\*\*/g, '***$1***')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

beforeAll(() => {
  // jsdom lacks these; ProseMirror only needs them to exist.
  Object.assign(window, { getSelection: window.getSelection ?? (() => null) })
  Range.prototype.getClientRects =
    Range.prototype.getClientRects ?? (() => [] as unknown as DOMRectList)
  Range.prototype.getBoundingClientRect =
    Range.prototype.getBoundingClientRect ??
    (() => ({ x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 }) as DOMRect)
})

afterEach(async () => {
  await editor?.destroy()
  editor = null
})

describe('markdown round-trip', () => {
  it('preserves headings, emphasis, lists, quotes, code, tables and rules', async () => {
    const input = [
      '# Heading 1',
      '',
      '## Heading 2',
      '',
      'Paragraph with **bold**, *italic*, ~~strike~~, `code` and a [link](https://example.com).',
      '',
      '> Quote',
      '',
      '* one',
      '* two',
      '  * nested',
      '',
      '1. first',
      '2. second',
      '',
      '* [ ] todo',
      '* [x] done',
      '',
      '***',
      '',
      '```ts',
      'const x = 1',
      '```',
      '',
      '| a | b |',
      '| - | - |',
      '| 1 | 2 |',
      ''
    ].join('\n')
    const output = await roundTrip(input)
    const out = normalize(output)
    for (const fragment of [
      '# Heading 1',
      '## Heading 2',
      '**bold**',
      '*italic*',
      '~~strike~~',
      '`code`',
      '[link](https://example.com)',
      '> Quote',
      '* one',
      '* nested',
      '1. first',
      '2. second',
      '* [ ] todo',
      '* [x] done',
      '***',
      '```ts',
      'const x = 1',
      '| a | b |'
    ]) {
      expect(out, fragment).toContain(fragment)
    }
  })

  it('keeps Notely inline extensions as portable HTML / ==highlight==', async () => {
    const input =
      'Text with <u>underline</u>, ==highlight==, H<sub>2</sub>O, x<sup>2</sup>, <span style="color:#dc2626">red</span> and <span style="background-color:#fef9c3">bg</span>.'
    const output = await roundTrip(input)
    expect(output).toContain('<u>underline</u>')
    expect(output).toContain('==highlight==')
    expect(output).toContain('<sub>2</sub>')
    expect(output).toContain('<sup>2</sup>')
    expect(output).toContain('<span style="color:#dc2626">red</span>')
    expect(output).toContain('<span style="background-color:#fef9c3">bg</span>')
  })

  it('turns lone video "images" into video blocks and writes them back unchanged', async () => {
    const input = [
      '![Demo](../assets/demo-clip.mp4)',
      '',
      '![](<file:///D:/Videos/My%20trip.webm>)',
      '',
      '![Talk](https://www.youtube.com/watch?v=dQw4w9WgXcQ)',
      '',
      '![](https://vimeo.com/76979871)',
      '',
      '![Logo](../assets/logo.png)',
      '',
      'Inline ![clip](../assets/inline.mp4) stays an image.'
    ].join('\n')
    const output = await roundTrip(input)
    const doc = editor!.action((ctx) => ctx.get(editorViewCtx).state.doc)
    const videos: string[] = []
    doc.descendants((node) => {
      if (node.type.name === 'notely_video') videos.push(String(node.attrs.src))
    })
    expect(videos).toEqual([
      '../assets/demo-clip.mp4',
      'file:///D:/Videos/My%20trip.webm',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://vimeo.com/76979871'
    ])
    const out = normalize(output)
    expect(out).toContain('![Demo](../assets/demo-clip.mp4)')
    expect(out).toContain('file:///D:/Videos/My%20trip.webm')
    expect(out).toContain('![Talk](https://www.youtube.com/watch?v=dQw4w9WgXcQ)')
    expect(out).toContain('![](https://vimeo.com/76979871)')
    expect(out).toContain('![Logo](../assets/logo.png)')
    expect(out).toContain('Inline ![clip](../assets/inline.mp4) stays an image.')
  })

  it('inserts a video block with the insert command', async () => {
    await roundTrip('Intro')
    editor!.action(
      callCommand(insertVideoCommand.key, { src: '../assets/new.mp4', alt: 'New clip' })
    )
    expect(normalize(editor!.action(getMarkdown()))).toContain('![New clip](../assets/new.mp4)')
  })

  it('is stable: serialising twice gives the same document', async () => {
    const fixture = readFileSync(resolve('tests/fixtures/markdown/full-document.md'), 'utf8')
    const once = await roundTrip(fixture)
    await editor?.destroy()
    editor = null
    const twice = await roundTrip(once)
    expect(normalize(twice)).toBe(normalize(once))
  })

  it('does not silently drop unsupported blocks (details, callouts, math, footnotes)', async () => {
    const fixture = readFileSync(resolve('tests/fixtures/markdown/full-document.md'), 'utf8')
    const output = await roundTrip(fixture)
    expect(output).toContain('<details>')
    expect(output).toContain('[!NOTE]')
    expect(output).toContain('[^1]')
    expect(output).toContain('E = mc^2')
    expect(output).toContain('![alt text](../assets/picture.png)')
    // Reference-style links are resolved into inline links (documented limitation).
    expect(output).toContain('[link](https://example.com/reference)')
  })

  it('clears all inline marks and converts headings back to paragraphs', async () => {
    const input =
      '# **Bold**, *italic*, <u>underline</u>, ==highlight==, <span style="color:#dc2626">red</span>'
    await roundTrip(input)
    editor!.action((ctx) => {
      const view = ctx.get(editorViewCtx)
      view.dispatch(view.state.tr.setSelection(new AllSelection(view.state.doc)))
    })
    editor!.action(callCommand(clearFormattingCommand.key))
    const output = normalize(editor!.action(getMarkdown()))
    expect(output).toBe('Bold, italic, underline, highlight, red')
  })

  it('removes bullet, ordered, task, nested lists and blockquotes when clearing formatting', async () => {
    // Single bullet item with text selection
    await roundTrip('* **Bullet item**')
    editor!.action((ctx) => {
      const view = ctx.get(editorViewCtx)
      view.dispatch(
        view.state.tr.setSelection(
          TextSelection.create(view.state.doc, 3, view.state.doc.content.size - 3)
        )
      )
    })
    editor!.action(callCommand(clearFormattingCommand.key))
    expect(normalize(editor!.action(getMarkdown()))).toBe('Bullet item')

    // Ordered list (multiple items selected)
    await roundTrip('1. First item\n2. Second item')
    editor!.action((ctx) => {
      const view = ctx.get(editorViewCtx)
      view.dispatch(
        view.state.tr.setSelection(
          TextSelection.create(view.state.doc, 3, view.state.doc.content.size - 3)
        )
      )
    })
    editor!.action(callCommand(clearFormattingCommand.key))
    expect(normalize(editor!.action(getMarkdown()))).toBe('First item\n\nSecond item')

    // Task list (checklist) with bold mark
    await roundTrip('* [ ] **Task item**')
    editor!.action((ctx) => {
      const view = ctx.get(editorViewCtx)
      view.dispatch(
        view.state.tr.setSelection(
          TextSelection.create(view.state.doc, 3, view.state.doc.content.size - 3)
        )
      )
    })
    editor!.action(callCommand(clearFormattingCommand.key))
    expect(normalize(editor!.action(getMarkdown()))).toBe('Task item')

    // Mixed selection (AllSelection: heading + nested bullet list + checklist + blockquote)
    await roundTrip('# **Heading**\n\n* Outer\n  * Nested\n\n* [x] Done task\n\n> *Quoted*')
    editor!.action((ctx) => {
      const view = ctx.get(editorViewCtx)
      view.dispatch(view.state.tr.setSelection(new AllSelection(view.state.doc)))
    })
    editor!.action(callCommand(clearFormattingCommand.key))
    expect(normalize(editor!.action(getMarkdown()))).toBe(
      'Heading\n\nOuter\n\nNested\n\nDone task\n\nQuoted'
    )
  })

  it('triggers clear formatting from the Mod-\\ shortcut and registers it in SHORTCUTS', async () => {
    await roundTrip('## **Styled heading**')
    editor!.action((ctx) => {
      const view = ctx.get(editorViewCtx)
      view.dispatch(view.state.tr.setSelection(new AllSelection(view.state.doc)))
      view.dom.dispatchEvent(
        new KeyboardEvent('keydown', { key: '\\', ctrlKey: true, bubbles: true, cancelable: true })
      )
    })
    const output = normalize(editor!.action(getMarkdown()))
    expect(output).toBe('Styled heading')
    expect(SHORTCUTS).toContainEqual(
      expect.objectContaining({ id: 'clear-formatting', keys: 'Ctrl+\\', scope: 'editor' })
    )
    expect(RESERVED_KEYS.has('Ctrl+\\')).toBe(true)
  })

  it('customizes the floating selection toolbar items and toggles list kinds', async () => {
    type Item = {
      key: string
      label?: string
      shortcut?: string
      active: (ctx: never) => boolean
      onRun?: (ctx: never) => void
    }
    const groups: Array<{ key: string; label: string; items: Item[] }> = [
      {
        key: 'formatting',
        label: 'Formatting',
        items: [
          { key: 'bold', active: () => false },
          { key: 'italic', active: () => false },
          { key: 'strikethrough', active: () => false }
        ]
      },
      {
        key: 'function',
        label: 'Function',
        items: [
          { key: 'code', active: () => false },
          { key: 'latex', active: () => false },
          { key: 'link', active: () => false }
        ]
      }
    ]
    const makeGroup = (group: { key: string; label: string; items: Item[] }) => ({
      group,
      addItem(key: string, item: Omit<Item, 'key'>) {
        group.items.push({ ...item, key })
        return this
      },
      clear() {
        group.items = []
        return this
      }
    })
    const builder = {
      clear: () => builder,
      addGroup: (key: string, label: string) => {
        const group = { key, label, items: [] as Item[] }
        groups.push(group)
        return makeGroup(group)
      },
      getGroup: (key: string) => {
        const group = groups.find((entry) => entry.key === key)
        if (!group) throw new Error(`Missing group ${key}`)
        return makeGroup(group)
      },
      build: () => groups
    } as unknown as SelectionToolbarBuilder

    customizeSelectionToolbar(builder, {
      bold: 'Bold',
      italic: 'Italic',
      inlineCode: 'Inline code',
      link: 'Link',
      clearFormatting: 'Clear formatting',
      bulletList: 'Bulleted list',
      orderedList: 'Numbered list',
      checklist: 'Checklist'
    })

    expect(
      groups.map((group) => ({ key: group.key, items: group.items.map((i) => i.key) }))
    ).toEqual([
      { key: 'formatting', items: ['bold', 'italic', 'clear-formatting'] },
      { key: 'function', items: ['code', 'link'] },
      { key: 'list', items: ['bullet-list', 'ordered-list', 'task-list'] }
    ])

    await roundTrip('Item text')
    const listItems = groups.find((group) => group.key === 'list')!.items
    const findItem = (key: string) => listItems.find((item) => item.key === key)!

    editor!.action((ctx) => {
      const view = ctx.get(editorViewCtx)
      view.dispatch(
        view.state.tr.setSelection(
          TextSelection.create(view.state.doc, 1, view.state.doc.content.size - 1)
        )
      )
      expect(activeListKind(view.state)).toBeNull()

      findItem('bullet-list').onRun?.(ctx as never)
      expect(activeListKind(view.state)).toBe('bullet')
      expect(findItem('bullet-list').active(ctx as never)).toBe(true)

      findItem('ordered-list').onRun?.(ctx as never)
      expect(activeListKind(view.state)).toBe('ordered')
      expect(findItem('ordered-list').active(ctx as never)).toBe(true)

      findItem('task-list').onRun?.(ctx as never)
      expect(activeListKind(view.state)).toBe('task')
      expect(findItem('task-list').active(ctx as never)).toBe(true)
    })
  })
})
