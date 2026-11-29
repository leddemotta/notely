// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Editor, defaultValueCtx, rootCtx } from '@milkdown/kit/core'
import { commonmark } from '@milkdown/kit/preset/commonmark'
import { gfm } from '@milkdown/kit/preset/gfm'
import { getMarkdown } from '@milkdown/kit/utils'
import { notelyExtensions } from '@/components/editor/milkdown-extensions'

/**
 * Round-trip tests: Markdown -> ProseMirror document -> Markdown through the same parser and
 * serializer the editor uses (CommonMark + GFM + Notely extensions), headless in jsdom.
 */

let editor: Editor | null = null

async function roundTrip(markdown: string): Promise<string> {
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
})
