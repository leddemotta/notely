import type { PDFDocumentProxy } from 'pdfjs-dist'

/** An opening PDF: `destroy()` frees the worker side (also mid-load). */
export interface PdfHandle {
  promise: Promise<PDFDocumentProxy>
  destroy: () => Promise<void>
}

/**
 * pdf.js, loaded on demand (only when a PDF is previewed) with its worker bundled as a local
 * asset. PDFs are read from `notely-asset://media/…`; nothing leaves the machine.
 */

type PdfJs = typeof import('pdfjs-dist')

let pdfjsPromise: Promise<PdfJs> | null = null

function loadPdfJs(): Promise<PdfJs> {
  pdfjsPromise ??= Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  ]).then(([pdfjs, worker]) => {
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default
    return pdfjs
  })
  return pdfjsPromise
}

export function openPdf(url: string): PdfHandle {
  const task = loadPdfJs().then((pdfjs) => pdfjs.getDocument({ url, enableXfa: false }))
  return {
    promise: task.then((loading) => loading.promise),
    destroy: () => task.then((loading) => loading.destroy())
  }
}

/** The render in progress on each canvas: pdf.js refuses two renders on one canvas at once. */
const activeRenders = new WeakMap<HTMLCanvasElement, { cancel: () => void }>()

/**
 * Renders one page into a canvas `cssWidth` pixels wide (sharp on high-DPI screens). A render
 * still running on the same canvas (zoom changed) is cancelled first.
 */
export async function renderPdfPage(
  doc: PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  cssWidth: number
): Promise<void> {
  activeRenders.get(canvas)?.cancel()
  const page = await doc.getPage(pageNumber)
  const base = page.getViewport({ scale: 1 })
  const ratio = window.devicePixelRatio || 1
  const viewport = page.getViewport({ scale: (cssWidth / base.width) * ratio })
  // Draw off-screen, then copy, so a cancelled render never leaves a half-drawn page.
  const scratch = document.createElement('canvas')
  scratch.width = Math.floor(viewport.width)
  scratch.height = Math.floor(viewport.height)
  const task = page.render({ canvas: scratch, viewport })
  activeRenders.set(canvas, task)
  try {
    await task.promise
  } finally {
    if (activeRenders.get(canvas) === task) activeRenders.delete(canvas)
  }
  canvas.width = scratch.width
  canvas.height = scratch.height
  canvas.style.width = `${Math.floor(viewport.width / ratio)}px`
  canvas.style.height = `${Math.floor(viewport.height / ratio)}px`
  canvas.getContext('2d')?.drawImage(scratch, 0, 0)
  page.cleanup()
}

/* Thumbnails: the first page as a small PNG, cached per file version, two at a time. */

const THUMB_CACHE_LIMIT = 200
const thumbCache = new Map<string, Promise<string>>()
let running = 0
const queue: Array<() => void> = []

function withSlot<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      running += 1
      task()
        .then(resolve, reject)
        .finally(() => {
          running -= 1
          queue.shift()?.()
        })
    }
    if (running < 2) run()
    else queue.push(run)
  })
}

/** Data URL of the PDF's first page, `width` CSS pixels wide. */
export function pdfThumbnail(url: string, version: number, width: number): Promise<string> {
  const key = `${url}#${version}#${width}`
  const cached = thumbCache.get(key)
  if (cached) return cached
  const promise = withSlot(async () => {
    const handle = openPdf(url)
    try {
      const doc = await handle.promise
      const canvas = document.createElement('canvas')
      await renderPdfPage(doc, 1, canvas, width)
      return canvas.toDataURL('image/png')
    } finally {
      void handle.destroy()
    }
  })
  promise.catch(() => thumbCache.delete(key))
  thumbCache.set(key, promise)
  if (thumbCache.size > THUMB_CACHE_LIMIT) {
    const oldest = thumbCache.keys().next().value
    if (oldest !== undefined) thumbCache.delete(oldest)
  }
  return promise
}
