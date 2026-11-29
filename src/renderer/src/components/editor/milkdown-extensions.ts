/**
 * Notely Markdown extensions for Milkdown.
 *
 * CommonMark/GFM have no syntax for underline, highlight, super/subscript or colored text.
 * These marks are stored as inline HTML (`<u>`, `<mark>`, `<sup>`, `<sub>`, `<span style>`),
 * which GitHub-flavoured renderers display correctly; highlight additionally accepts the
 * `==text==` convention used by Obsidian/Typora. See docs/MARKDOWN-EDITOR.md for the
 * compatibility notes.
 */
import type { Ctx } from '@milkdown/kit/ctx'
import { $command, $markSchema, $prose, $remark } from '@milkdown/kit/utils'
import { keymap } from '@milkdown/kit/prose/keymap'
import { toggleMark } from '@milkdown/kit/prose/commands'
import { InputRule, inputRules } from '@milkdown/kit/prose/inputrules'
import { TextSelection, type Command, type EditorState } from '@milkdown/kit/prose/state'
import type { Mark, MarkType, ParseRule } from '@milkdown/kit/prose/model'
import {
  paragraphSchema,
  turnIntoTextCommand,
  wrapInBulletListCommand
} from '@milkdown/kit/preset/commonmark'
import type { Node as MdastNode, Parent, PhrasingContent, Root, Text } from 'mdast'
import type { Handle } from 'mdast-util-to-markdown'
import { visit } from 'unist-util-visit'

/* ------------------------------------------------------------------ */
/* mdast node types                                                    */
/* ------------------------------------------------------------------ */

type InlineKind = 'underline' | 'highlight' | 'superscript' | 'subscript' | 'textColor' | 'bgColor'

interface InlineNode extends Parent {
  type: InlineKind
  color?: string
  children: PhrasingContent[]
}

const TAG_FOR_KIND: Record<Exclude<InlineKind, 'textColor' | 'bgColor'>, string> = {
  underline: 'u',
  highlight: 'mark',
  superscript: 'sup',
  subscript: 'sub'
}

const OPEN_TAG = /^<(u|mark|sup|sub)>$/i
const OPEN_SPAN = /^<span\s+style="([^"]*)">$/i
const CLOSE_TAG = /^<\/(u|mark|sup|sub|span)>$/i
const COLOR_VALUE = /^(#[0-9a-f]{3,8}|rgba?\([^)]*\)|[a-z]+)$/i

function kindForOpen(html: string): { kind: InlineKind; tag: string; color?: string } | null {
  const simple = OPEN_TAG.exec(html)
  if (simple) {
    const tag = simple[1].toLowerCase()
    const kind = (Object.keys(TAG_FOR_KIND) as Array<keyof typeof TAG_FOR_KIND>).find(
      (key) => TAG_FOR_KIND[key] === tag
    )
    return kind ? { kind, tag } : null
  }
  const span = OPEN_SPAN.exec(html)
  if (span) {
    const style = span[1]
    const bg = /background-color\s*:\s*([^;]+)/i.exec(style)
    if (bg && COLOR_VALUE.test(bg[1].trim()))
      return { kind: 'bgColor', tag: 'span', color: bg[1].trim() }
    const fg = /(?:^|;)\s*color\s*:\s*([^;]+)/i.exec(style)
    if (fg && COLOR_VALUE.test(fg[1].trim()))
      return { kind: 'textColor', tag: 'span', color: fg[1].trim() }
  }
  return null
}

/** Turns `html` sibling pairs into inline nodes, and `==text==` into highlight nodes. */
function transformChildren(parent: Parent): void {
  const children = parent.children as MdastNode[]
  for (let i = 0; i < children.length; i++) {
    const node = children[i]
    if (node.type !== 'html') continue
    const open = kindForOpen((node as unknown as { value: string }).value.trim())
    if (!open) continue
    let depth = 0
    let closeIndex = -1
    for (let j = i + 1; j < children.length; j++) {
      const candidate = children[j]
      if (candidate.type !== 'html') continue
      const value = (candidate as unknown as { value: string }).value.trim()
      const nestedOpen = kindForOpen(value)
      if (nestedOpen && nestedOpen.tag === open.tag) depth += 1
      const close = CLOSE_TAG.exec(value)
      if (close && close[1].toLowerCase() === open.tag) {
        if (depth === 0) {
          closeIndex = j
          break
        }
        depth -= 1
      }
    }
    if (closeIndex === -1) continue
    const inner = children.slice(i + 1, closeIndex) as PhrasingContent[]
    const replacement: InlineNode = {
      type: open.kind,
      children: inner,
      ...(open.color ? { color: open.color } : {})
    }
    children.splice(i, closeIndex - i + 1, replacement as unknown as MdastNode)
    transformChildren(replacement)
  }
  splitHighlightText(parent)
}

const HIGHLIGHT_SYNTAX = /==([^=\n]+?)==/g

function splitHighlightText(parent: Parent): void {
  const children = parent.children as MdastNode[]
  for (let i = 0; i < children.length; i++) {
    const node = children[i]
    if (node.type !== 'text') continue
    const value = (node as Text).value
    if (!value.includes('==')) continue
    const parts: MdastNode[] = []
    let last = 0
    for (const match of value.matchAll(HIGHLIGHT_SYNTAX)) {
      const start = match.index ?? 0
      if (start > last) parts.push({ type: 'text', value: value.slice(last, start) } as Text)
      parts.push({
        type: 'highlight',
        children: [{ type: 'text', value: match[1] } as Text]
      } as unknown as MdastNode)
      last = start + match[0].length
    }
    if (parts.length === 0) continue
    if (last < value.length) parts.push({ type: 'text', value: value.slice(last) } as Text)
    children.splice(i, 1, ...parts)
    i += parts.length - 1
  }
}

function phrasing(
  node: InlineNode,
  state: Parameters<Handle>[2],
  info: Parameters<Handle>[3]
): string {
  return state.containerPhrasing(node as unknown as Parameters<typeof state.containerPhrasing>[0], {
    ...info,
    before: '',
    after: ''
  })
}

const toMarkdownHandlers: Record<InlineKind, Handle> = {
  underline: (node, _parent, state, info) => `<u>${phrasing(node as InlineNode, state, info)}</u>`,
  highlight: (node, _parent, state, info) => `==${phrasing(node as InlineNode, state, info)}==`,
  superscript: (node, _parent, state, info) =>
    `<sup>${phrasing(node as InlineNode, state, info)}</sup>`,
  subscript: (node, _parent, state, info) =>
    `<sub>${phrasing(node as InlineNode, state, info)}</sub>`,
  textColor: (node, _parent, state, info) =>
    `<span style="color:${(node as InlineNode).color}">${phrasing(node as InlineNode, state, info)}</span>`,
  bgColor: (node, _parent, state, info) =>
    `<span style="background-color:${(node as InlineNode).color}">${phrasing(node as InlineNode, state, info)}</span>`
}

/** Remark plugin: parse inline HTML pairs / `==x==` into nodes and serialise them back. */
export const notelyInlineRemark = $remark('notely-inline-html', () => {
  return function notelyInline(this: { data: (key?: string, value?: unknown) => unknown }) {
    const data = this.data() as Record<string, unknown[]>
    const extensions = (data.toMarkdownExtensions ??= []) as unknown[]
    extensions.push({
      handlers: toMarkdownHandlers,
      // Do not escape `=` sequences we produce for highlights.
      unsafe: []
    })
    return (tree: Root) => {
      visit(tree, (node) => {
        if ('children' in node && Array.isArray((node as Parent).children)) {
          transformChildren(node as Parent)
        }
      })
    }
  }
})

/* ------------------------------------------------------------------ */
/* ProseMirror marks                                                   */
/* ------------------------------------------------------------------ */

function simpleMark(
  kind: Exclude<InlineKind, 'textColor' | 'bgColor'>,
  tag: string,
  extraParse: ParseRule[] = []
) {
  return $markSchema(kind, () => ({
    parseDOM: [{ tag }, ...extraParse],
    toDOM: () => [tag, { class: `notely-${kind}` }, 0],
    parseMarkdown: {
      match: (node) => node.type === kind,
      runner: (state, node, markType) => {
        state.openMark(markType)
        state.next((node as InlineNode).children as never)
        state.closeMark(markType)
      }
    },
    toMarkdown: {
      match: (mark) => mark.type.name === kind,
      runner: (state, mark) => {
        state.withMark(mark, kind)
      }
    }
  }))
}

export const underlineSchema = simpleMark('underline', 'u', [
  {
    style: 'text-decoration',
    getAttrs: (value: unknown) => (String(value).includes('underline') ? null : false)
  }
])
export const highlightSchema = simpleMark('highlight', 'mark')
export const superscriptSchema = simpleMark('superscript', 'sup')
export const subscriptSchema = simpleMark('subscript', 'sub')

function colorMark(kind: 'textColor' | 'bgColor', styleProperty: 'color' | 'background-color') {
  return $markSchema(kind, () => ({
    attrs: { color: { default: '#000000' } },
    parseDOM: [
      {
        style: styleProperty,
        getAttrs: (value: unknown) => {
          const color = String(value).trim()
          return COLOR_VALUE.test(color) ? { color } : false
        }
      }
    ],
    toDOM: (mark) => [
      'span',
      { style: `${styleProperty}:${mark.attrs.color}`, class: `notely-${kind}` },
      0
    ],
    parseMarkdown: {
      match: (node) => node.type === kind,
      runner: (state, node, markType) => {
        state.openMark(markType, { color: (node as InlineNode).color })
        state.next((node as InlineNode).children as never)
        state.closeMark(markType)
      }
    },
    toMarkdown: {
      match: (mark) => mark.type.name === kind,
      runner: (state, mark) => {
        state.withMark(mark, kind, undefined, { color: mark.attrs.color })
      }
    }
  }))
}

export const textColorSchema = colorMark('textColor', 'color')
export const bgColorSchema = colorMark('bgColor', 'background-color')

/* ------------------------------------------------------------------ */
/* Commands                                                            */
/* ------------------------------------------------------------------ */

export const toggleUnderlineCommand = $command(
  'ToggleUnderline',
  (ctx) => () => toggleMark(underlineSchema.type(ctx))
)
export const toggleHighlightCommand = $command(
  'ToggleHighlight',
  (ctx) => () => toggleMark(highlightSchema.type(ctx))
)
export const toggleSuperscriptCommand = $command(
  'ToggleSuperscript',
  (ctx) => () => toggleMark(superscriptSchema.type(ctx))
)
export const toggleSubscriptCommand = $command(
  'ToggleSubscript',
  (ctx) => () => toggleMark(subscriptSchema.type(ctx))
)

function setColorCommand(ctx: Ctx, markType: MarkType, color: string | null): Command {
  return (state, dispatch) => {
    const { from, to, empty } = state.selection
    if (empty) return false
    const tr = state.tr.removeMark(from, to, markType)
    if (color) tr.addMark(from, to, markType.create({ color }))
    dispatch?.(tr.scrollIntoView())
    void ctx
    return true
  }
}

export const setTextColorCommand = $command(
  'SetTextColor',
  (ctx) => (color?: string) => setColorCommand(ctx, textColorSchema.type(ctx), color ?? null)
)
export const setBgColorCommand = $command(
  'SetBgColor',
  (ctx) => (color?: string) => setColorCommand(ctx, bgColorSchema.type(ctx), color ?? null)
)

/** Removes every mark in the selection and turns the block back into a paragraph. */
export const clearFormattingCommand = $command(
  'ClearFormatting',
  (ctx) => () => (state, dispatch, view) => {
    const { from, to, empty } = state.selection
    let tr = state.tr
    if (!empty) {
      Object.values(state.schema.marks).forEach((markType) => {
        tr = tr.removeMark(from, to, markType)
      })
      tr = tr.setStoredMarks([])
    }
    dispatch?.(tr)
    const turnIntoText = ctx.get(turnIntoTextCommand.key)
    if (turnIntoText && view) turnIntoText()(view.state, view.dispatch, view)
    return true
  }
)

/** Wraps the selection in a bullet list and marks every item as an unchecked task. */
export const wrapInTaskListCommand = $command(
  'WrapInTaskList',
  (ctx) => () => (_state, dispatch, view) => {
    const wrap = ctx.get(wrapInBulletListCommand.key)
    if (!view) return false
    wrap()(view.state, view.dispatch, view)
    const next = view.state
    const tr = next.tr
    let changed = false
    next.doc.nodesBetween(next.selection.from, next.selection.to, (node, pos) => {
      if (node.type.name === 'list_item' && node.attrs.checked === null) {
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, checked: false })
        changed = true
      }
      return true
    })
    if (changed) dispatch?.(tr)
    return true
  }
)

/* ------------------------------------------------------------------ */
/* Keymap and input rules                                              */
/* ------------------------------------------------------------------ */

export const notelyKeymap = $prose((ctx) =>
  keymap({
    'Mod-u': toggleMark(underlineSchema.type(ctx)),
    'Mod-Shift-h': toggleMark(highlightSchema.type(ctx)),
    'Mod-.': toggleMark(superscriptSchema.type(ctx)),
    'Mod-,': toggleMark(subscriptSchema.type(ctx))
  })
)

function wrappingMarkRule(regexp: RegExp, getMark: (state: EditorState) => Mark): InputRule {
  return new InputRule(regexp, (state, match, start, end) => {
    const text = match[1]
    if (!text) return null
    const tr = state.tr
    tr.replaceWith(start, end, state.schema.text(text, [getMark(state)]))
    tr.setSelection(TextSelection.create(tr.doc, start + text.length))
    // Must come after setSelection (which resets stored marks) so typing continues unmarked.
    return tr.removeStoredMark(getMark(state).type)
  })
}

export const highlightInputRule = $prose((ctx) => {
  const type = highlightSchema.type(ctx)
  const rule = wrappingMarkRule(/==([^=]+)==$/, () => type.create())
  return inputRules({ rules: [rule] })
})

/** Everything the editor needs, in load order. */
export const notelyExtensions = [
  notelyInlineRemark,
  underlineSchema,
  highlightSchema,
  superscriptSchema,
  subscriptSchema,
  textColorSchema,
  bgColorSchema,
  toggleUnderlineCommand,
  toggleHighlightCommand,
  toggleSuperscriptCommand,
  toggleSubscriptCommand,
  setTextColorCommand,
  setBgColorCommand,
  clearFormattingCommand,
  wrapInTaskListCommand,
  notelyKeymap,
  highlightInputRule
].flat()

export { paragraphSchema }
