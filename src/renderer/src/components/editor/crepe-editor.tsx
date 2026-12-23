import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { Crepe } from '@milkdown/crepe'
import type { Ctx } from '@milkdown/kit/ctx'
import { editorViewCtx, editorViewOptionsCtx } from '@milkdown/kit/core'
import { callCommand, replaceAll } from '@milkdown/kit/utils'
import { insertImageCommand } from '@milkdown/kit/preset/commonmark'
import type { $Command } from '@milkdown/kit/utils'
import '@milkdown/crepe/theme/common/style.css'
import './editor-theme.css'
import { codeBlockTheme } from './code-theme'
import { notelyExtensions } from './milkdown-extensions'
import { selectionToolbarConfig, type SelectionToolbarLabels } from './selection-toolbar'
import {
  insertVideoCommand,
  videoRuntimeExtensions,
  type InsertVideoPayload,
  type VideoLabels
} from './video-block'

export interface CrepeEditorHandle {
  /** Runs a Milkdown command by its key. */
  run: <T>(command: $Command<T>, payload?: T) => boolean
  /** Runs an arbitrary action against the editor context. */
  action: <T>(fn: (ctx: Ctx) => T) => T | undefined
  getMarkdown: () => string
  insertImage: (src: string, alt: string) => void
  /** Inserts a video block (a file path, a `file:` URL or a YouTube / Vimeo link). */
  insertVideo: (src: string, alt: string) => void
  /** Replaces the whole document (used by split view and external reloads). */
  replace: (markdown: string) => void
  focus: () => void
  /** True when the editor currently has a non-empty text selection. */
  hasSelection: () => boolean
  /** Text of the current selection, or of the block under the cursor when nothing is selected. */
  getSelectionText: () => string
  /**
   * Types `text` at the cursor (replacing any selection), adding a space when it would otherwise
   * stick to the previous word. Used by voice transcription.
   */
  insertText: (text: string) => void
}

export interface CrepeEditorProps {
  /** Initial document. Later changes are applied through the imperative `replace`. */
  defaultValue: string
  readOnly?: boolean
  placeholder?: string
  onChange: (markdown: string) => void
  onReady?: () => void
  /** Stores an image and returns the path to write into the Markdown. */
  uploadImage: (file: File) => Promise<string>
  /** Maps a Markdown image URL to something the renderer can display. */
  resolveImage: (src: string) => Promise<string>
  /** Called from the slash menu "Create task" entry with the selected/block text. */
  onCreateTask?: (text: string) => void
  /** Stores video files dropped or pasted on the editor; returns what to insert. */
  importVideos?: (files: File[]) => Promise<Array<InsertVideoPayload | null>>
  /** Called from the slash menu "Video" entry (opens the insert-video dialog). */
  onInsertVideo?: () => void
  labels: CrepeEditorLabels
}

export interface CrepeEditorLabels extends SelectionToolbarLabels {
  /** Slash menu group and its "Create task" and "Video" entries. */
  group: string
  createTask: string
  video: string
  /** Texts of the video player block. */
  videoBlock: VideoLabels
  /** Accessible names: the document, code blocks and the table "+" buttons. */
  content: string
  codeBlock: string
  addRow: string
  addColumn: string
}

/**
 * Crepe renders a few widgets without accessible names or with list markup that screen readers
 * misread (each list item is wrapped in a `div` inside the `ul`). Fix them up as they appear.
 */
function labelCrepeWidgets(root: HTMLElement, labels: CrepeEditorLabels): () => void {
  const apply = () => {
    root.querySelectorAll<HTMLElement>('.milkdown-list-item-block').forEach((block) => {
      if (block.getAttribute('role') !== 'none') block.setAttribute('role', 'none')
    })
    root
      .querySelectorAll<HTMLElement>('[data-role="x-line-drag-handle"] .add-button')
      .forEach((button) => {
        if (!button.getAttribute('aria-label')) button.setAttribute('aria-label', labels.addRow)
      })
    root
      .querySelectorAll<HTMLElement>('[data-role="y-line-drag-handle"] .add-button')
      .forEach((button) => {
        if (!button.getAttribute('aria-label')) button.setAttribute('aria-label', labels.addColumn)
      })
  }
  apply()
  const observer = new MutationObserver(apply)
  observer.observe(root, { childList: true, subtree: true })
  return () => observer.disconnect()
}

const VIDEO_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/></svg>'

const TASK_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 18H3"/><path d="m15 18 2 2 4-4"/><path d="M16 12H3"/><path d="M16 6H3"/></svg>'

function selectionText(ctx: Ctx): string {
  const view = ctx.get(editorViewCtx)
  const { state } = view
  const { from, to, empty, $from } = state.selection
  if (!empty) return state.doc.textBetween(from, to, '\n')
  return $from.parent.textContent
}

/**
 * Milkdown Crepe wrapped for React. The instance is created once per mount; callers remount
 * (change the `key`) when they need a brand-new document, and use `replace` for in-place updates.
 */
export const CrepeEditor = forwardRef<CrepeEditorHandle, CrepeEditorProps>(function CrepeEditor(
  {
    defaultValue,
    readOnly = false,
    placeholder,
    onChange,
    onReady,
    uploadImage,
    resolveImage,
    onCreateTask,
    importVideos,
    onInsertVideo,
    labels
  },
  ref
) {
  const rootRef = useRef<HTMLDivElement>(null)
  const crepeRef = useRef<Crepe | null>(null)
  const readyRef = useRef(false)
  const current = {
    onChange,
    onReady,
    uploadImage,
    resolveImage,
    onCreateTask,
    importVideos,
    onInsertVideo,
    labels
  }
  const latest = useRef(current)
  latest.current = current

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    let disposed = false
    const crepe = new Crepe({
      root,
      defaultValue,
      features: {
        [Crepe.Feature.Latex]: true,
        [Crepe.Feature.TopBar]: false,
        [Crepe.Feature.AI]: false
      },
      featureConfigs: {
        [Crepe.Feature.Placeholder]: { text: placeholder ?? '', mode: 'doc' },
        [Crepe.Feature.CodeMirror]: { theme: codeBlockTheme(labels.codeBlock) },
        [Crepe.Feature.ImageBlock]: {
          onUpload: (file) => latest.current.uploadImage(file),
          blockOnUpload: (file) => latest.current.uploadImage(file),
          inlineOnUpload: (file) => latest.current.uploadImage(file),
          proxyDomURL: (url) => latest.current.resolveImage(url)
        },
        [Crepe.Feature.Toolbar]: selectionToolbarConfig(labels),
        [Crepe.Feature.BlockEdit]: {
          buildMenu: (builder) => {
            const group = builder.addGroup('notely', labels.group).addItem('create-task', {
              label: labels.createTask,
              icon: TASK_ICON,
              onRun: (ctx) => latest.current.onCreateTask?.(selectionText(ctx))
            })
            if (latest.current.onInsertVideo) {
              group.addItem('insert-video', {
                label: labels.video,
                icon: VIDEO_ICON,
                onRun: () => latest.current.onInsertVideo?.()
              })
            }
          }
        }
      }
    })
    crepe.editor.use(notelyExtensions)
    crepe.editor.use(
      videoRuntimeExtensions(() => ({
        resolve: (src) => latest.current.resolveImage(src),
        importFiles: (files) => latest.current.importVideos?.(files) ?? Promise.resolve([]),
        labels: latest.current.labels.videoBlock
      }))
    )
    crepe.editor.config((ctx) => {
      ctx.update(editorViewOptionsCtx, (previous) => {
        const base = previous.attributes
        return {
          ...previous,
          attributes: (state) => ({
            ...(typeof base === 'function' ? base(state) : base),
            'aria-label': labels.content,
            'aria-multiline': 'true'
          })
        }
      })
    })
    const stopLabelling = labelCrepeWidgets(root, labels)
    crepe.on((listener) => {
      listener.markdownUpdated((_ctx, markdown, previous) => {
        if (markdown !== previous) latest.current.onChange(markdown)
      })
    })
    crepeRef.current = crepe
    void crepe.create().then(() => {
      if (disposed) return
      readyRef.current = true
      crepe.setReadonly(readOnly)
      latest.current.onReady?.()
    })
    return () => {
      disposed = true
      stopLabelling()
      readyRef.current = false
      crepeRef.current = null
      void crepe.destroy()
    }
    // The document is only read at mount; remount with a new key to load another document.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (readyRef.current) crepeRef.current?.setReadonly(readOnly)
  }, [readOnly])

  useImperativeHandle(
    ref,
    () => ({
      run: (command, payload) => {
        const crepe = crepeRef.current
        if (!crepe || !readyRef.current) return false
        return crepe.editor.action(callCommand(command.key, payload))
      },
      action: (fn) => {
        const crepe = crepeRef.current
        if (!crepe || !readyRef.current) return undefined
        return crepe.editor.action(fn)
      },
      getMarkdown: () => crepeRef.current?.getMarkdown() ?? '',
      insertImage: (src, alt) => {
        const crepe = crepeRef.current
        if (!crepe || !readyRef.current) return
        crepe.editor.action(callCommand(insertImageCommand.key, { src, alt }))
      },
      insertVideo: (src, alt) => {
        const crepe = crepeRef.current
        if (!crepe || !readyRef.current) return
        crepe.editor.action(callCommand(insertVideoCommand.key, { src, alt }))
        crepe.editor.action((ctx) => ctx.get(editorViewCtx).focus())
      },
      replace: (markdown) => {
        const crepe = crepeRef.current
        if (!crepe || !readyRef.current) return
        if (crepe.getMarkdown() === markdown) return
        crepe.editor.action(replaceAll(markdown))
      },
      focus: () => {
        crepeRef.current?.editor.action((ctx) => ctx.get(editorViewCtx).focus())
      },
      hasSelection: () =>
        crepeRef.current?.editor.action((ctx) => !ctx.get(editorViewCtx).state.selection.empty) ??
        false,
      getSelectionText: () => crepeRef.current?.editor.action(selectionText) ?? '',
      insertText: (text) => {
        const crepe = crepeRef.current
        if (!crepe || !readyRef.current || text.length === 0) return
        crepe.editor.action((ctx) => {
          const view = ctx.get(editorViewCtx)
          const { state } = view
          const { from, to, $from } = state.selection
          const before = $from.parentOffset > 0 ? state.doc.textBetween(from - 1, from) : ''
          const after = state.doc.textBetween(to, Math.min(to + 1, $from.end()))
          const prefix = before && !/\s/.test(before) ? ' ' : ''
          const suffix = after && !/\s/.test(after) ? ' ' : ''
          view.dispatch(state.tr.insertText(`${prefix}${text}${suffix}`).scrollIntoView())
          view.focus()
        })
      }
    }),
    []
  )

  return <div ref={rootRef} className="notely-crepe h-full min-h-0 overflow-y-auto" />
})
