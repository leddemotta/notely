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
import { commandsCtx } from '@milkdown/kit/core'
import { $command, $markSchema, $prose, $remark } from '@milkdown/kit/utils'
import { keymap } from '@milkdown/kit/prose/keymap'
import { lift, setBlockType, toggleMark } from '@milkdown/kit/prose/commands'
import { InputRule, inputRules } from '@milkdown/kit/prose/inputrules'
import { TextSelection, type Command, type EditorState } from '@milkdown/kit/prose/state'
import type { EditorView } from '@milkdown/kit/prose/view'
import type {
  DOMOutputSpec,
  Mark,
  MarkType,
  Node as ProseNode,
  ParseRule
} from '@milkdown/kit/prose/model'
import {
  bulletListSchema,
  liftListItemCommand,
  orderedListSchema,
  paragraphSchema,
  wrapInBulletListCommand,
  wrapInOrderedListCommand
} from '@milkdown/kit/preset/commonmark'
import type { Node as MdastNode, Parent, PhrasingContent, Root, Text } from 'mdast'
import type { Handle } from 'mdast-util-to-markdown'
import { visit } from 'unist-util-visit'
import { videoSchemaExtensions } from './video-block'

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

/**
 * Color marks keep the chosen color inline (so copied HTML keeps it) and also expose it as a CSS
 * variable, which editor-theme.css uses to adjust lightness per theme for readable contrast.
 */
function colorMark(kind: 'textColor' | 'bgColor', styleProperty: 'color' | 'background-color') {
  const variable = kind === 'textColor' ? '--notely-color' : '--notely-bg'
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
      {
        style: `${styleProperty}:${mark.attrs.color};${variable}:${mark.attrs.color}`,
        class: `notely-${kind}`
      },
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

const WRAPPER_NODES = new Set(['bullet_list', 'ordered_list', 'blockquote'])

/**
 * Lifts the selection out of lists (bullet, ordered, task, nested) and blockquotes.
 * Handles both selections inside a list/quote and mixed selections spanning multiple blocks.
 */
function liftWrappersInSelection(ctx: Ctx, view: EditorView): void {
  const commands = ctx.get(commandsCtx)

  const liftAtCurrentSelection = (): boolean => {
    let lifted = false
    for (let step = 0; step < 20; step++) {
      if (commands.call(liftListItemCommand.key)) {
        lifted = true
      } else if (lift(view.state, view.dispatch)) {
        lifted = true
      } else {
        break
      }
    }
    return lifted
  }

  liftAtCurrentSelection()

  const initial = view.state.selection
  if (initial.empty) return

  let rangeFrom = initial.from
  let rangeTo = initial.to
  let mixedLifted = false

  for (let pass = 0; pass < 50; pass++) {
    const { doc } = view.state
    let targetPos: number | null = null
    doc.nodesBetween(rangeFrom, rangeTo, (node, pos) => {
      if (targetPos !== null) return false
      if (!WRAPPER_NODES.has(node.type.name)) return true
      node.nodesBetween(
        Math.max(0, rangeFrom - pos - 1),
        Math.min(node.content.size, rangeTo - pos - 1),
        (inner, innerOffset) => {
          if (targetPos !== null) return false
          if (inner.isTextblock) {
            targetPos = pos + 1 + innerOffset + 1
            return false
          }
          return true
        }
      )
      return targetPos === null
    })
    if (targetPos === null) break

    const beforeDoc = view.state.doc
    view.dispatch(view.state.tr.setSelection(TextSelection.create(beforeDoc, targetPos)))
    const lifted = liftAtCurrentSelection()
    if (!lifted || view.state.doc === beforeDoc) break

    mixedLifted = true
    const sizeDelta = view.state.doc.content.size - beforeDoc.content.size
    rangeTo = Math.max(rangeFrom, Math.min(view.state.doc.content.size, rangeTo + sizeDelta))
    rangeFrom = Math.min(rangeFrom, rangeTo)
  }

  if (mixedLifted) {
    const maxPos = view.state.doc.content.size
    const clampedFrom = Math.max(0, Math.min(rangeFrom, maxPos))
    const clampedTo = Math.max(clampedFrom, Math.min(rangeTo, maxPos))
    const restored = TextSelection.between(
      view.state.doc.resolve(clampedFrom),
      view.state.doc.resolve(clampedTo)
    )
    view.dispatch(view.state.tr.setSelection(restored))
  }
}

/**
 * Clears formatting.
 * - Part of a line selected: removes the inline marks of the selected text only.
 * - Nothing selected, or whole blocks selected: also lifts out of lists and blockquotes and
 *   turns headings/code blocks back into plain paragraphs.
 */
function clearFormatting(ctx: Ctx): Command {
  return (state, dispatch, view) => {
    const { from, to, empty, $from, $to } = state.selection
    const wholeBlocks =
      empty || ($from.parentOffset === 0 && $to.parentOffset === $to.parent.content.size)
    if (dispatch) {
      let tr = state.tr
      if (!empty) {
        Object.values(state.schema.marks).forEach((markType) => {
          tr = tr.removeMark(from, to, markType)
        })
      }
      tr = tr.setStoredMarks([])
      dispatch(tr)
      if (view && wholeBlocks) {
        liftWrappersInSelection(ctx, view)
        setBlockType(paragraphSchema.type(ctx))(view.state, view.dispatch)
      }
    }
    return true
  }
}

export const clearFormattingCommand = $command(
  'ClearFormatting',
  (ctx) => () => clearFormatting(ctx)
)

export type ListKind = 'bullet' | 'ordered' | 'task'

interface ListAtSelection {
  node: ProseNode
  pos: number
  kind: ListKind
}

/** Innermost bullet/ordered list around the selection, and what kind of list it is. */
function listAtSelection(state: EditorState): ListAtSelection | null {
  const { $from } = state.selection
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth)
    const name = node.type.name
    if (name !== 'bullet_list' && name !== 'ordered_list') continue
    let task = false
    node.forEach((child) => {
      if (child.attrs.checked !== null && child.attrs.checked !== undefined) task = true
    })
    const kind: ListKind = name === 'ordered_list' ? 'ordered' : task ? 'task' : 'bullet'
    return { node, pos: $from.before(depth), kind }
  }
  return null
}

/** Returns which list type wraps the current selection, or null outside a list. */
export function activeListKind(state: EditorState): ListKind | null {
  return listAtSelection(state)?.kind ?? null
}

/**
 * Toolbar list buttons behave as toggles: outside a list they wrap the block in the requested
 * list; in a list of the same kind they lift the item out of it; in a list of another kind they
 * convert that list in place (bullet ↔ numbered ↔ checklist), keeping its items.
 */
function toggleList(ctx: Ctx, kind: ListKind): Command {
  return (state, dispatch, view) => {
    if (!view) return false
    const commands = ctx.get(commandsCtx)
    const list = listAtSelection(state)

    if (!list) {
      const wrapped = commands.call(
        kind === 'ordered' ? wrapInOrderedListCommand.key : wrapInBulletListCommand.key
      )
      if (wrapped && kind === 'task') markTaskItems(view.state, view.dispatch)
      return wrapped
    }
    if (list.kind === kind) return commands.call(liftListItemCommand.key)

    const listType = state.schema.nodes[kind === 'ordered' ? 'ordered_list' : 'bullet_list']
    if (!listType) return false
    const tr = state.tr.setNodeMarkup(list.pos, listType, { spread: list.node.attrs.spread })
    list.node.forEach((child, offset) => {
      if (child.type.name !== 'list_item') return
      tr.setNodeMarkup(list.pos + 1 + offset, undefined, {
        ...child.attrs,
        listType: kind === 'ordered' ? 'ordered' : 'bullet',
        checked: kind === 'task' ? (child.attrs.checked ?? false) : null
      })
    })
    dispatch?.(tr)
    return true
  }
}

/** Marks the items of the list around the selection as unchecked tasks. */
function markTaskItems(state: EditorState, dispatch: (tr: EditorState['tr']) => void): void {
  const list = listAtSelection(state)
  if (!list) return
  const tr = state.tr
  list.node.forEach((child, offset) => {
    if (child.type.name === 'list_item' && child.attrs.checked === null) {
      tr.setNodeMarkup(list.pos + 1 + offset, undefined, { ...child.attrs, checked: false })
    }
  })
  if (tr.docChanged) dispatch(tr)
}

export const toggleBulletListCommand = $command(
  'ToggleBulletList',
  (ctx) => () => toggleList(ctx, 'bullet')
)
export const toggleOrderedListCommand = $command(
  'ToggleOrderedList',
  (ctx) => () => toggleList(ctx, 'ordered')
)
export const toggleTaskListCommand = $command(
  'ToggleTaskList',
  (ctx) => () => toggleList(ctx, 'task')
)

/**
 * Lists carry an explicit `role="list"`: Crepe wraps every item in a `div` (role none) inside the
 * `ul`/`ol`, which screen readers and axe otherwise report as an invalid list.
 */
function withListRole(spec: DOMOutputSpec): DOMOutputSpec {
  if (!Array.isArray(spec)) return spec
  const [tag, maybeAttrs, ...rest] = spec as [string, ...unknown[]]
  if (maybeAttrs && typeof maybeAttrs === 'object' && !Array.isArray(maybeAttrs)) {
    return [
      tag,
      { ...(maybeAttrs as Record<string, unknown>), role: 'list' },
      ...rest
    ] as DOMOutputSpec
  }
  return [
    tag,
    { role: 'list' },
    ...(maybeAttrs === undefined ? [] : [maybeAttrs]),
    ...rest
  ] as DOMOutputSpec
}

export const accessibleBulletListSchema = bulletListSchema.extendSchema((previous) => (ctx) => {
  const base = previous(ctx)
  return { ...base, toDOM: (node) => withListRole(base.toDOM!(node)) }
})
export const accessibleOrderedListSchema = orderedListSchema.extendSchema((previous) => (ctx) => {
  const base = previous(ctx)
  return { ...base, toDOM: (node) => withListRole(base.toDOM!(node)) }
})

/* ------------------------------------------------------------------ */
/* Keymap and input rules                                              */
/* ------------------------------------------------------------------ */

export const notelyKeymap = $prose((ctx) =>
  keymap({
    'Mod-u': toggleMark(underlineSchema.type(ctx)),
    'Mod-Shift-h': toggleMark(highlightSchema.type(ctx)),
    'Mod-.': toggleMark(superscriptSchema.type(ctx)),
    'Mod-,': toggleMark(subscriptSchema.type(ctx)),
    'Mod-\\': clearFormatting(ctx)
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
  toggleBulletListCommand,
  toggleOrderedListCommand,
  toggleTaskListCommand,
  accessibleBulletListSchema,
  accessibleOrderedListSchema,
  notelyKeymap,
  highlightInputRule,
  videoSchemaExtensions
].flat()

export { paragraphSchema }
