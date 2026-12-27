import { useEffect, useRef, useState } from 'react'
import { PlayIcon } from 'lucide-react'
import type { MediaFile } from '@shared/schemas/media'
import { mediaFileUrl, mediaThumbnailUrl } from '@/lib/media-url'
import { pdfThumbnail } from '@/lib/pdf'
import { cn } from '@/lib/utils'

/** True once the element has come near the viewport (then stays true). */
function useNearViewport<T extends Element>(): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (!element || visible) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '200px' }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [visible])
  return [ref, visible]
}

interface MediaThumbnailProps {
  file: MediaFile
  /** Shown when there is no preview or it fails to load. */
  fallback: React.ReactNode
  /** Approximate rendered width, for PDF page rendering. */
  width?: number
  /** Small list-view thumbnails skip the play badge. */
  compact?: boolean
}

/**
 * Tile preview of a media file: images and videos as a small thumbnail made by Windows (videos
 * with a play badge; their first frame in a <video> element when Windows has none) and PDFs as
 * their first page. Everything loads only when the tile is near the viewport, and never the
 * whole file for an image, so long lists of large photos stay light.
 */
export function MediaThumbnail({
  file,
  fallback,
  width = 240,
  compact = false
}: MediaThumbnailProps): React.JSX.Element {
  const [broken, setBroken] = useState(false)
  /** Windows had no thumbnail for this video: show its first frame instead. */
  const [noVideoThumbnail, setNoVideoThumbnail] = useState(false)
  const [ref, near] = useNearViewport<HTMLDivElement>()
  const [pdfImage, setPdfImage] = useState<string | null>(null)
  const kind = file.preview ?? (file.thumbnail ? 'image' : null)
  const url = mediaFileUrl(file)
  const thumbnailUrl = mediaThumbnailUrl(file, width <= 128 ? 128 : width <= 256 ? 256 : 512)

  useEffect(() => {
    if (kind !== 'pdf' || !near) return
    let cancelled = false
    pdfThumbnail(url, file.modifiedAt, width)
      .then((image) => {
        if (!cancelled) setPdfImage(image)
      })
      .catch(() => {
        if (!cancelled) setBroken(true)
      })
    return () => {
      cancelled = true
    }
  }, [kind, near, url, file.modifiedAt, width])

  let content: React.ReactNode = fallback
  if (!broken && kind === 'image') {
    content = (
      <img
        src={thumbnailUrl}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setBroken(true)}
        className="size-full object-cover"
      />
    )
  } else if (!broken && kind === 'video' && near) {
    content = (
      <>
        {noVideoThumbnail ? (
          <video
            src={`${url}#t=0.5`}
            preload="metadata"
            muted
            playsInline
            disablePictureInPicture
            tabIndex={-1}
            aria-hidden="true"
            onError={() => setBroken(true)}
            className="pointer-events-none size-full bg-black object-cover"
          />
        ) : (
          <img
            src={thumbnailUrl}
            alt=""
            decoding="async"
            onError={() => setNoVideoThumbnail(true)}
            className="size-full bg-black object-cover"
          />
        )}
        {!compact && (
          <span className="bg-background/85 text-foreground absolute bottom-2 left-2 flex size-6 items-center justify-center rounded-full shadow-xs">
            <PlayIcon className="size-3 fill-current" />
          </span>
        )}
      </>
    )
  } else if (!broken && kind === 'pdf' && pdfImage) {
    content = <img src={pdfImage} alt="" className="size-full bg-white object-cover object-top" />
  }

  return (
    <div ref={ref} className={cn('relative flex size-full items-center justify-center')}>
      {content}
    </div>
  )
}
