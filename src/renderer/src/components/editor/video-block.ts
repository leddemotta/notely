/**
 * Videos in notes.
 *
 * On disk a video is the image syntax alone on a line, `![title](target)`, where the target is a
 * playable video file (`../assets/clip.mp4`, or a `file:` URL inside a linked media folder) or a
 * YouTube / Vimeo link. Other Markdown editors show it as an image link, so the note stays
 * readable. In the editor it becomes a `notely_video` block with a player.
 *
 * Web videos never load on their own: the block shows a card, and the provider's privacy-enhanced
 * player (youtube-nocookie, Vimeo with Do Not Track) is created only when the user clicks it.
 */
import type { Ctx } from '@milkdown/kit/ctx'
import { $command, $nodeSchema, $prose, $remark, $view } from '@milkdown/kit/utils'
import { Plugin, TextSelection } from '@milkdown/kit/prose/state'
import type { EditorView, NodeView } from '@milkdown/kit/prose/view'
import type { Node as ProseNode } from '@milkdown/kit/prose/model'
import type { Image, Paragraph, Parent, Root } from 'mdast'
import { visit } from 'unist-util-visit'
import { isVideoFile, noteVideoOf } from '@shared/utils/note-video'

const NODE = 'notely_video'
const MDAST = 'notelyVideo'

interface VideoMdast {
  type: typeof MDAST
  url: string
  alt: string
  title: string | null
}

/** Crepe turns a lone image into this before (or after) Notely's plugin runs. */
interface ImageBlockMdast {
  type: 'image-block'
  url: string
  alt?: string | null
  title?: string | null
}

function videoNode(url: string, alt: string | null | undefined, title: string | null | undefined) {
  return { type: MDAST, url, alt: alt ?? '', title: title ?? null } satisfies VideoMdast
}

/** Remark: a paragraph holding only a video "image" (or Crepe's image block of one) → video. */
export const videoRemark = $remark('notely-video', () => () => (tree: Root) => {
  visit(tree, (node, index, parent) => {
    if (!parent || index === undefined) return
    const children = (parent as Parent).children as unknown[]
    if (node.type === 'paragraph') {
      const only = (node as Paragraph).children
      if (only.length !== 1 || only[0].type !== 'image') return
      const image = only[0] as Image
      if (!noteVideoOf(image.url)) return
      children.splice(index, 1, videoNode(image.url, image.alt, image.title))
      return
    }
    if ((node.type as string) === 'image-block') {
      const block = node as unknown as ImageBlockMdast
      if (!noteVideoOf(block.url)) return
      children.splice(index, 1, videoNode(block.url, block.alt, block.title))
    }
  })
})

export const videoBlockSchema = $nodeSchema(NODE, () => ({
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  isolating: true,
  marks: '',
  attrs: {
    src: { default: '' },
    alt: { default: '' },
    title: { default: null }
  },
  parseDOM: [
    {
      tag: 'figure[data-notely-video]',
      getAttrs: (dom) => {
        const element = dom as HTMLElement
        return {
          src: element.getAttribute('data-src') ?? '',
          alt: element.getAttribute('data-alt') ?? '',
          title: null
        }
      }
    }
  ],
  toDOM: (node) => [
    'figure',
    {
      'data-notely-video': '',
      'data-src': String(node.attrs.src),
      'data-alt': String(node.attrs.alt ?? '')
    }
  ],
  parseMarkdown: {
    match: (node) => node.type === MDAST,
    runner: (state, node, type) => {
      const video = node as unknown as VideoMdast
      state.addNode(type, { src: video.url, alt: video.alt, title: video.title })
    }
  },
  toMarkdown: {
    match: (node) => node.type.name === NODE,
    runner: (state, node) => {
      state.openNode('paragraph')
      state.addNode('image', undefined, undefined, {
        url: node.attrs.src,
        alt: node.attrs.alt,
        title: node.attrs.title
      })
      state.closeNode()
    }
  }
}))

export interface InsertVideoPayload {
  src: string
  alt?: string
}

/** Inserts a video block at the selection (replacing it). */
export const insertVideoCommand = $command(
  'InsertVideo',
  (ctx) => (payload?: InsertVideoPayload) => (state, dispatch) => {
    if (!payload?.src) return false
    const node = videoBlockSchema.type(ctx).create({ src: payload.src, alt: payload.alt ?? '' })
    dispatch?.(state.tr.replaceSelectionWith(node).scrollIntoView())
    return true
  }
)

/** Schema, Markdown parsing/serialising and the insert command (no DOM needed: tests use it). */
export const videoSchemaExtensions = [videoRemark, videoBlockSchema, insertVideoCommand].flat()

/* ------------------------------------------------------------------ */
/* Player (node view) and drops: these need the app, so they are set up per editor        */
/* ------------------------------------------------------------------ */

export interface VideoLabels {
  /** Card button, e.g. "Load the YouTube video". */
  load: (provider: string) => string
  /** One line under the button: the player comes from the provider's site. */
  privacy: string
  openInBrowser: string
  missing: string
}

export interface VideoRuntime {
  /** Maps the Markdown target of a video file to a URL the player can load ('' when unknown). */
  resolve: (src: string) => Promise<string>
  /** Stores dropped or pasted video files; returns what to insert (null entries are skipped). */
  importFiles: (files: File[]) => Promise<Array<InsertVideoPayload | null>>
  labels: VideoLabels
}

const PROVIDER_NAMES = { youtube: 'YouTube', vimeo: 'Vimeo' } as const

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text) node.textContent = text
  return node
}

function fileName(src: string): string {
  const path = src.split(/[?#]/)[0] ?? ''
  const name = path.split(/[\\/]/).pop() ?? ''
  try {
    return decodeURIComponent(name)
  } catch {
    return name
  }
}

class VideoNodeView implements NodeView {
  dom: HTMLElement
  private video: HTMLVideoElement | null = null

  constructor(
    private node: ProseNode,
    private readonly runtime: () => VideoRuntime
  ) {
    this.dom = element('figure', 'notely-video')
    this.dom.contentEditable = 'false'
    this.dom.setAttribute('data-notely-video', '')
    this.render()
  }

  private render(): void {
    this.teardown()
    this.dom.replaceChildren()
    const src = String(this.node.attrs.src)
    const alt = String(this.node.attrs.alt ?? '')
    const target = noteVideoOf(src)
    const { labels } = this.runtime()
    const frame = element('div', 'notely-video-frame')
    this.dom.append(frame)

    if (target?.kind === 'web') {
      const provider = PROVIDER_NAMES[target.provider]
      this.dom.dataset.kind = 'web'
      const card = element('div', 'notely-video-card')
      const load = element('button', 'notely-video-load', labels.load(provider))
      load.type = 'button'
      const privacy = element('p', 'notely-video-privacy', labels.privacy)
      const open = element('a', 'notely-video-open', labels.openInBrowser)
      open.href = target.watchUrl
      open.target = '_blank'
      open.rel = 'noreferrer noopener'
      card.append(load, privacy, open)
      frame.append(card)
      load.addEventListener('click', () => {
        const iframe = element('iframe', 'notely-video-embed')
        iframe.src = target.embedUrl
        iframe.title = alt || provider
        iframe.allow = 'fullscreen; picture-in-picture; encrypted-media'
        iframe.allowFullscreen = true
        iframe.referrerPolicy = 'strict-origin-when-cross-origin'
        iframe.setAttribute(
          'sandbox',
          'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox'
        )
        frame.replaceChildren(iframe)
      })
    } else {
      this.dom.dataset.kind = 'file'
      const video = element('video', 'notely-video-player')
      video.controls = true
      video.preload = 'metadata'
      video.playsInline = true
      if (alt) video.setAttribute('aria-label', alt)
      const missing = () => {
        frame.replaceChildren(element('p', 'notely-video-missing', `${labels.missing}: ${src}`))
      }
      video.addEventListener('error', missing)
      frame.append(video)
      this.video = video
      void this.runtime()
        .resolve(src)
        .then((url) => {
          if (this.video !== video) return
          if (url) video.src = url
          else missing()
        })
        .catch(missing)
    }

    const caption =
      alt || (target?.kind === 'web' ? PROVIDER_NAMES[target.provider] : fileName(src))
    if (caption) this.dom.append(element('figcaption', 'notely-video-caption', caption))
  }

  private teardown(): void {
    if (!this.video) return
    this.video.pause()
    this.video.removeAttribute('src')
    this.video.load()
    this.video = null
  }

  update(node: ProseNode): boolean {
    if (node.type !== this.node.type) return false
    const changed = node.attrs.src !== this.node.attrs.src || node.attrs.alt !== this.node.attrs.alt
    this.node = node
    if (changed) this.render()
    return true
  }

  selectNode(): void {
    this.dom.classList.add('ProseMirror-selectednode')
  }

  deselectNode(): void {
    this.dom.classList.remove('ProseMirror-selectednode')
  }

  /** The player, the card's controls and the link handle their own events. */
  stopEvent(event: Event): boolean {
    const target = event.target as HTMLElement | null
    return Boolean(target?.closest('video, iframe, button, a'))
  }

  ignoreMutation(): boolean {
    return true
  }

  destroy(): void {
    this.teardown()
  }
}

function videoFiles(list: FileList | null | undefined): File[] {
  return Array.from(list ?? []).filter((file) => isVideoFile(file.name))
}

/** Inserts the imported videos at `pos` (a drop) or at the selection (a paste). */
function insertImported(
  ctx: Ctx,
  view: EditorView,
  items: Array<InsertVideoPayload | null>,
  pos: number | null
): void {
  const type = videoBlockSchema.type(ctx)
  let tr = view.state.tr
  if (pos !== null) {
    const clamped = Math.max(0, Math.min(pos, tr.doc.content.size))
    tr = tr.setSelection(TextSelection.near(tr.doc.resolve(clamped)))
  }
  for (const item of items) {
    if (item?.src) tr = tr.replaceSelectionWith(type.create({ src: item.src, alt: item.alt ?? '' }))
  }
  if (tr.docChanged) view.dispatch(tr.scrollIntoView())
}

/**
 * The player and drag-and-drop / paste of video files. `runtime` is read on every use, so the
 * editor can hand in fresh callbacks without recreating the extension.
 */
export function videoRuntimeExtensions(runtime: () => VideoRuntime) {
  const view = $view(videoBlockSchema.node, () => (node) => new VideoNodeView(node, runtime))
  const drop = $prose(
    (ctx) =>
      new Plugin({
        props: {
          handleDrop: (editorView, event, _slice, moved) => {
            if (moved) return false
            const files = videoFiles(event.dataTransfer?.files)
            if (files.length === 0) return false
            event.preventDefault()
            const pos =
              editorView.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ?? null
            void runtime()
              .importFiles(files)
              .then((items) => insertImported(ctx, editorView, items, pos))
            return true
          },
          handlePaste: (editorView, event) => {
            const files = videoFiles(event.clipboardData?.files)
            if (files.length === 0) return false
            event.preventDefault()
            void runtime()
              .importFiles(files)
              .then((items) => insertImported(ctx, editorView, items, null))
            return true
          }
        }
      })
  )
  return [view, drop].flat()
}
