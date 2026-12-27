import { nativeImage, net, protocol } from 'electron'
import { createReadStream, promises as fs } from 'node:fs'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pathToFileURL } from 'node:url'
import { ASSET_PROTOCOL } from '@shared/constants/storage'
import { fileExtension, mediaPreviewKind, previewContentType } from '@shared/utils/media'
import { assetCorsHeaders, assetPreflightHeaders } from '@main/security/asset-cors'
import { parseByteRange } from '@main/security/byte-range'
import { isInsideDirectory } from '@main/services/storage/data-paths'
import { logger } from '@main/utils/logger'

/** `originals/` (raw imported documents) is deliberately not served. */
const ALLOWED_SUBDIRECTORIES = new Set(['assets', 'logo', 'notes'])

/** Serves a local file with headers that stop content sniffing and active content. */
async function serveFile(file: string): Promise<Response> {
  const response = await net.fetch(pathToFileURL(file).toString())
  const headers = new Headers(response.headers)
  headers.set('Cache-Control', 'no-cache')
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set(
    'Content-Security-Policy',
    "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox"
  )
  return new Response(response.body, { status: response.status, headers })
}

const SAFE_HEADERS = {
  'Cache-Control': 'no-cache',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; sandbox"
}

/**
 * Serves a linked video or PDF with byte ranges, so the player can seek and pdf.js can read the
 * parts it needs. Images keep going through `serveFile`.
 */
async function serveMediaFile(
  file: string,
  request: Request,
  cors: Record<string, string>
): Promise<Response> {
  const contentType = previewContentType(file)
  if (!contentType) return serveFile(file)
  const stat = await fs.stat(file)
  if (!stat.isFile()) return new Response('Not found', { status: 404 })
  const size = stat.size
  const rangeHeader = request.headers.get('range')
  const range = parseByteRange(rangeHeader, size)
  if (rangeHeader && !range) {
    return new Response(null, {
      status: 416,
      headers: { ...SAFE_HEADERS, ...cors, 'Content-Range': `bytes */${size}` }
    })
  }
  const { start, end } = range ?? { start: 0, end: Math.max(0, size - 1) }
  const length = size === 0 ? 0 : end - start + 1
  const body =
    length === 0
      ? null
      : (Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream<Uint8Array>)
  return new Response(body, {
    status: range ? 206 : 200,
    headers: {
      ...SAFE_HEADERS,
      ...cors,
      'Content-Type': contentType,
      'Content-Length': String(length),
      'Accept-Ranges': 'bytes',
      ...(range ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {})
    }
  })
}

/** Thumbnail sizes (longest side, px) the renderer may ask for with `?thumb=`. */
const THUMBNAIL_SIZES = new Set([128, 256, 512])

/**
 * A small preview of a linked image or video, made by Windows (the Explorer thumbnail cache), so
 * a grid of large photos does not decode every file at full size. Null when Windows has no
 * thumbnail for the file (unknown format, damaged file).
 */
async function serveThumbnail(file: string, size: number): Promise<Response | null> {
  try {
    const image = await nativeImage.createThumbnailFromPath(file, { width: size, height: size })
    if (image.isEmpty()) return null
    // JPEG for photos and video frames; PNG keeps the transparency of everything else.
    const opaque = mediaPreviewKind(file) === 'video' || /^jpe?g$/.test(fileExtension(file))
    const body = opaque ? image.toJPEG(82) : image.toPNG()
    return new Response(new Uint8Array(body), {
      status: 200,
      headers: {
        ...SAFE_HEADERS,
        'Content-Type': opaque ? 'image/jpeg' : 'image/png',
        'Content-Length': String(body.length)
      }
    })
  } catch {
    return null
  }
}

/** Must run before `app.whenReady()`. */
export function registerAssetScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: ASSET_PROTOCOL,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        // pdf.js fetches linked PDFs; `asset-cors.ts` answers only the app's own origin.
        corsEnabled: true,
        stream: true,
        bypassCSP: false
      }
    }
  ])
}

export interface AssetProtocolResolvers {
  /**
   * Absolute path of a previewable file (image, playable video, PDF) inside a linked media
   * source, or null when the source is unknown, the path escapes it or the file cannot be
   * previewed. Used by `notely-asset://media/<sourceId>/...`.
   */
  resolveMediaFile?: (sourceId: string, relativePath: string) => string | null
  /** A stored task image (`notely-asset://attachments/<taskId>/<file>`), or null. */
  resolveAttachment?: (taskId: string, fileName: string) => string | null
}

/**
 * Serves `notely-asset://<projectId>/<relative path>` from the project directory.
 * Only files inside the project's own sub-directories can be read; traversal is rejected.
 * `notely-asset://media/<sourceId>/<relative path>` serves images, videos and PDFs from linked
 * media folders (for thumbnails and the in-app viewer) through the resolver, which re-validates
 * the path against the source.
 */
export function registerAssetProtocolHandler(
  projectsDir: string,
  faviconsDir: string,
  resolvers: AssetProtocolResolvers = {}
): void {
  protocol.handle(ASSET_PROTOCOL, (request) => {
    try {
      const url = new URL(request.url)
      const projectId = url.hostname
      if (projectId === 'media') {
        const [sourceId, ...rest] = url.pathname
          .split('/')
          .filter((segment) => segment.length > 0)
          .map((segment) => decodeURIComponent(segment))
        if (!sourceId || !/^[0-9a-f-]{36}$/i.test(sourceId) || !resolvers.resolveMediaFile) {
          return new Response('Forbidden', { status: 403 })
        }
        if (rest.some((segment) => segment === '..' || segment.includes('\\'))) {
          return new Response('Forbidden', { status: 403 })
        }
        const origin = request.headers.get('origin')
        if (request.method === 'OPTIONS') {
          const preflight = assetPreflightHeaders(origin)
          return preflight
            ? new Response(null, { status: 204, headers: preflight })
            : new Response('Forbidden', { status: 403 })
        }
        const file = resolvers.resolveMediaFile(sourceId, rest.join('/'))
        if (!file) return new Response('Forbidden', { status: 403 })
        const full = () =>
          serveMediaFile(file, request, assetCorsHeaders(origin)).catch(
            () => new Response('Not found', { status: 404 })
          )
        const thumbnail = Number(url.searchParams.get('thumb'))
        const kind = mediaPreviewKind(file)
        if (THUMBNAIL_SIZES.has(thumbnail) && (kind === 'image' || kind === 'video')) {
          // Without a Windows thumbnail an image is served as it is; a video has no fallback
          // here (the tile then shows its first frame with a <video> element).
          return serveThumbnail(file, thumbnail).then(
            (response) =>
              response ?? (kind === 'image' ? full() : new Response('Not found', { status: 404 }))
          )
        }
        return full()
      }
      if (projectId === 'attachments') {
        const [taskId, fileName, ...extra] = url.pathname
          .split('/')
          .filter((segment) => segment.length > 0)
          .map((segment) => decodeURIComponent(segment))
        if (!taskId || !fileName || extra.length > 0 || !resolvers.resolveAttachment) {
          return new Response('Forbidden', { status: 403 })
        }
        const file = resolvers.resolveAttachment(taskId, fileName)
        if (!file) return new Response('Forbidden', { status: 403 })
        return serveFile(file)
      }
      if (projectId === 'favicons') {
        const name = decodeURIComponent(url.pathname.replace(/^\/+/, ''))
        if (!/^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/i.test(name))
          return new Response('Forbidden', { status: 403 })
        const file = join(faviconsDir, name)
        if (!isInsideDirectory(faviconsDir, file)) return new Response('Forbidden', { status: 403 })
        return serveFile(file)
      }
      if (!/^[0-9a-f-]{36}$/i.test(projectId))
        return new Response('Bad project id', { status: 400 })
      const segments = url.pathname
        .split('/')
        .filter((segment) => segment.length > 0)
        .map((segment) => decodeURIComponent(segment))
      if (segments.length < 2 || !ALLOWED_SUBDIRECTORIES.has(segments[0])) {
        return new Response('Forbidden', { status: 403 })
      }
      if (segments.some((segment) => segment === '..' || segment.includes('\\'))) {
        return new Response('Forbidden', { status: 403 })
      }
      const projectDir = join(projectsDir, projectId)
      const absolute = join(projectDir, ...segments)
      if (!isInsideDirectory(projectDir, absolute))
        return new Response('Forbidden', { status: 403 })
      // Videos embedded in notes: byte ranges, so the player can seek without reading it all.
      if (previewContentType(absolute)?.startsWith('video/')) {
        return serveMediaFile(absolute, request, {}).catch(
          () => new Response('Not found', { status: 404 })
        )
      }
      return serveFile(absolute)
    } catch (error) {
      logger.warn('Asset request rejected', { error: String(error) })
      return new Response('Bad request', { status: 400 })
    }
  })
}
