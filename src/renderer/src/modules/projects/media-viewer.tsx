import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  ExternalLinkIcon,
  FolderOpenIcon,
  ZoomInIcon,
  ZoomOutIcon
} from 'lucide-react'
import type { MediaFile } from '@shared/schemas/media'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useT } from '@/i18n'
import { formatBytes } from '@/lib/format'
import { openPdf, renderPdfPage } from '@/lib/pdf'
import { mediaFileUrl } from '@/lib/media-url'
import { cn } from '@/lib/utils'

interface MediaViewerProps {
  /** The previewable files of the current list, in display order. */
  files: MediaFile[]
  index: number | null
  onIndexChange: (index: number | null) => void
  onOpenExternal: (file: MediaFile) => void
  onReveal: (file: MediaFile) => void
  onCopyPath: (file: MediaFile) => void
}

/**
 * In-app viewer for linked media: images, videos (native player) and PDFs (pdf.js, every page,
 * rendered as it scrolls into view). Left/right arrows move through the list.
 */
export function MediaViewer({
  files,
  index,
  onIndexChange,
  onOpenExternal,
  onReveal,
  onCopyPath
}: MediaViewerProps): React.JSX.Element {
  const t = useT()
  const file = index !== null ? (files[index] ?? null) : null
  const hasPrevious = index !== null && index > 0
  const hasNext = index !== null && index < files.length - 1

  useEffect(() => {
    if (index === null) return
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.closest('video')) return
      if (event.key === 'ArrowLeft' && index > 0) onIndexChange(index - 1)
      else if (event.key === 'ArrowRight' && index < files.length - 1) onIndexChange(index + 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index, files.length, onIndexChange])

  const iconButton = (
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
    disabled = false
  ) => (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
          />
        }
      >
        {icon}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )

  return (
    <Dialog open={file !== null} onOpenChange={(open) => !open && onIndexChange(null)}>
      <DialogContent
        data-slot="media-viewer"
        // Room on both sides for the previous/next arrows, which sit outside the box.
        className="h-[calc(100dvh-2rem)] overflow-visible sm:max-w-[min(72rem,calc(100%-10rem))]"
      >
        {file && (
          <>
            <DialogHeader className="flex-row items-center gap-3">
              <div className="min-w-0 flex-1">
                <DialogTitle className="truncate text-base">{file.name}</DialogTitle>
                <p className="text-muted-foreground text-xs">
                  {file.extension.toUpperCase()} · {formatBytes(file.sizeBytes)}
                  {files.length > 1 && index !== null && (
                    <span className="ml-2 tabular-nums">
                      {t('media.viewerPosition', { current: index + 1, total: files.length })}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                {iconButton(t('media.copyPath'), <CopyIcon />, () => onCopyPath(file))}
                {iconButton(t('media.reveal'), <FolderOpenIcon />, () => onReveal(file))}
                {iconButton(t('media.openFile'), <ExternalLinkIcon />, () => onOpenExternal(file))}
              </div>
            </DialogHeader>
            {/* Not clipped, so the arrows can stand outside; the preview itself is clipped below. */}
            <div className="relative flex min-h-0 flex-1 flex-col">
              {hasPrevious && (
                <SideArrow
                  side="left"
                  label={t('media.viewerPrevious')}
                  onClick={() => index !== null && onIndexChange(index - 1)}
                />
              )}
              {hasNext && (
                <SideArrow
                  side="right"
                  label={t('media.viewerNext')}
                  onClick={() => index !== null && onIndexChange(index + 1)}
                />
              )}
              <div className="bg-muted/40 flex min-h-0 flex-1 flex-col overflow-hidden rounded-b-4xl">
                {file.preview === 'video' ? (
                  <video
                    key={mediaFileUrl(file)}
                    src={mediaFileUrl(file)}
                    controls
                    autoPlay
                    className="size-full min-h-0 flex-1 bg-black object-contain"
                  />
                ) : file.preview === 'pdf' ? (
                  <PdfPages
                    key={`${mediaFileUrl(file)}#${file.modifiedAt}`}
                    url={mediaFileUrl(file)}
                  />
                ) : (
                  <div className="flex min-h-0 flex-1 items-center justify-center p-4">
                    <img
                      key={mediaFileUrl(file)}
                      src={mediaFileUrl(file)}
                      alt={file.name}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Big previous/next button outside the left or right edge of the viewer, centred on the preview. */
function SideArrow({
  side,
  label,
  onClick
}: {
  side: 'left' | 'right'
  label: string
  onClick: () => void
}): React.JSX.Element {
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label={label}
      title={label}
      data-slot={`media-viewer-${side === 'left' ? 'previous' : 'next'}`}
      onClick={onClick}
      className={cn(
        'bg-background/90 absolute top-1/2 z-10 size-12 -translate-y-1/2 rounded-full shadow-lg backdrop-blur-sm [&_svg:not([class*=size-])]:size-6',
        // Just outside the box: 3rem button + 1rem gap.
        side === 'left' ? '-left-16' : '-right-16'
      )}
    >
      {side === 'left' ? <ChevronLeftIcon /> : <ChevronRightIcon />}
    </Button>
  )
}

const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2]

function PdfPages({ url }: { url: string }): React.JSX.Element {
  const t = useT()
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [failed, setFailed] = useState(false)
  const [zoom, setZoom] = useState(2)
  const [width, setWidth] = useState(0)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    const handle = openPdf(url)
    handle.promise
      .then((next) => {
        if (!cancelled) setDoc(next)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
      void handle.destroy().catch(() => undefined)
    }
  }, [url])

  useEffect(() => {
    const element = scrollRef.current
    if (!element) return
    const observer = new ResizeObserver(() => setWidth(element.clientWidth))
    observer.observe(element)
    setWidth(element.clientWidth)
    return () => observer.disconnect()
  }, [])

  const pageWidth = Math.max(200, Math.round((width - 48) * ZOOM_STEPS[zoom]))

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto px-6 py-4">
        {failed ? (
          <p className="text-muted-foreground py-10 text-center text-sm">
            {t('media.viewerFailed')}
          </p>
        ) : !doc || width === 0 ? (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            {Array.from({ length: doc.numPages }, (_, page) => (
              <PdfPage
                key={page}
                doc={doc}
                pageNumber={page + 1}
                width={pageWidth}
                root={scrollRef}
                label={t('media.viewerPage', { page: page + 1, total: doc.numPages })}
              />
            ))}
          </div>
        )}
      </div>
      {doc && (
        <div className="bg-background/90 absolute right-4 bottom-4 flex items-center gap-1 rounded-full border px-1.5 py-1 shadow-sm">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t('media.viewerZoomOut')}
            disabled={zoom === 0}
            onClick={() => setZoom((value) => Math.max(0, value - 1))}
          >
            <ZoomOutIcon />
          </Button>
          <span className="w-10 text-center text-xs tabular-nums">
            {Math.round(ZOOM_STEPS[zoom] * 100)}%
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t('media.viewerZoomIn')}
            disabled={zoom === ZOOM_STEPS.length - 1}
            onClick={() => setZoom((value) => Math.min(ZOOM_STEPS.length - 1, value + 1))}
          >
            <ZoomInIcon />
          </Button>
        </div>
      )}
    </div>
  )
}

/** One PDF page: a placeholder of A4 proportions until it scrolls near, then the rendered canvas. */
function PdfPage({
  doc,
  pageNumber,
  width,
  root,
  label
}: {
  doc: PDFDocumentProxy
  pageNumber: number
  width: number
  root: React.RefObject<HTMLDivElement | null>
  label: string
}): React.JSX.Element {
  const holderRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [near, setNear] = useState(false)
  const [rendered, setRendered] = useState(false)

  useEffect(() => {
    const element = holderRef.current
    if (!element || near) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true)
          observer.disconnect()
        }
      },
      { root: root.current, rootMargin: '800px 0px' }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [near, root])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!near || !canvas) return
    let cancelled = false
    renderPdfPage(doc, pageNumber, canvas, width)
      .then(() => {
        if (!cancelled) setRendered(true)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [near, doc, pageNumber, width])

  return (
    <div
      ref={holderRef}
      role="img"
      aria-label={label}
      data-slot="pdf-page"
      className="bg-white shadow-sm"
      style={rendered ? undefined : { width, height: Math.round(width * 1.414) }}
    >
      <canvas ref={canvasRef} className={rendered ? 'block' : 'hidden'} />
    </div>
  )
}
