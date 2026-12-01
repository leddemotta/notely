import { net, protocol } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ASSET_PROTOCOL } from '@shared/constants/storage'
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

/** Must run before `app.whenReady()`. */
export function registerAssetScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: ASSET_PROTOCOL,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
        bypassCSP: false
      }
    }
  ])
}

export interface AssetProtocolResolvers {
  /**
   * Absolute path of an image inside a linked media source, or null when the source is unknown,
   * the path escapes it or the file is not an image. Used by `notely-asset://media/<sourceId>/...`.
   */
  resolveMediaThumbnail?: (sourceId: string, relativePath: string) => string | null
}

/**
 * Serves `notely-asset://<projectId>/<relative path>` from the project directory.
 * Only files inside the project's own sub-directories can be read; traversal is rejected.
 * `notely-asset://media/<sourceId>/<relative path>` serves image thumbnails from linked media
 * folders through the resolver, which re-validates the path against the source.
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
        if (!sourceId || !/^[0-9a-f-]{36}$/i.test(sourceId) || !resolvers.resolveMediaThumbnail) {
          return new Response('Forbidden', { status: 403 })
        }
        if (rest.some((segment) => segment === '..' || segment.includes('\\'))) {
          return new Response('Forbidden', { status: 403 })
        }
        const file = resolvers.resolveMediaThumbnail(sourceId, rest.join('/'))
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
      return serveFile(absolute)
    } catch (error) {
      logger.warn('Asset request rejected', { error: String(error) })
      return new Response('Bad request', { status: 400 })
    }
  })
}
