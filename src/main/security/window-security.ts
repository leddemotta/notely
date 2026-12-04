import { shell, type BrowserWindow, type WebContents } from 'electron'
import { isAllowedExternalUrl } from '@shared/utils/url'
import { logger } from '@main/utils/logger'

/**
 * Applies navigation and permission restrictions to a window (see docs/SECURITY.md).
 * - No in-app navigation away from the renderer entry.
 * - No new windows: http(s)/mailto links open in the default browser, everything else is dropped.
 * - No <webview> tags; the only device permission is the microphone (audio only), for the
 *   offline voice transcription.
 */
export function hardenWindow(window: BrowserWindow, allowedOrigins: string[]): void {
  const contents = window.webContents

  contents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigation(url, allowedOrigins)) {
      event.preventDefault()
      logger.warn('Blocked navigation', { url: redact(url) })
    }
  })

  contents.on('will-redirect', (event, url) => {
    if (!isAllowedNavigation(url, allowedOrigins)) {
      event.preventDefault()
      logger.warn('Blocked redirect', { url: redact(url) })
    }
  })

  contents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url)) void shell.openExternal(url)
    else logger.warn('Blocked window.open', { url: redact(url) })
    return { action: 'deny' }
  })

  contents.on('will-attach-webview', (event) => {
    event.preventDefault()
    logger.warn('Blocked webview attachment')
  })

  contents.session.setPermissionRequestHandler((_webContents, permission, callback, details) => {
    // Clipboard writes (paste handling) and the microphone (offline voice notes). Never the camera.
    if (permission === 'media') {
      const types = 'mediaTypes' in details ? (details.mediaTypes ?? []) : []
      callback(types.length > 0 && types.every((type) => type === 'audio'))
      return
    }
    callback(permission === 'clipboard-sanitized-write')
  })

  contents.session.setPermissionCheckHandler((_webContents, permission, _origin, details) => {
    if (permission === 'media') return 'mediaType' in details && details.mediaType === 'audio'
    return permission === 'clipboard-sanitized-write'
  })

  disableDevToolsInProduction(contents)
}

/** `file:` entries are exact file URLs (the renderer entry), never the whole `file://` scheme. */
function fileKey(url: URL): string {
  return decodeURIComponent(`${url.host}${url.pathname}`).replace(/\\/g, '/').toLowerCase()
}

export function isAllowedNavigation(url: string, allowed: string[]): boolean {
  try {
    const parsed = new URL(url)
    if (parsed.protocol === 'file:') {
      return allowed
        .filter((entry) => entry.startsWith('file:'))
        .some((entry) => fileKey(new URL(entry)) === fileKey(parsed))
    }
    return allowed.includes(parsed.origin)
  } catch {
    return false
  }
}

function disableDevToolsInProduction(contents: WebContents): void {
  if (process.env.NODE_ENV === 'development' || process.env.ELECTRON_RENDERER_URL) return
  contents.on('devtools-opened', () => contents.closeDevTools())
}

/** Removes query strings and fragments so logs never capture tokens embedded in URLs. */
function redact(url: string): string {
  try {
    const parsed = new URL(url)
    return `${parsed.protocol}//${parsed.host}${parsed.pathname}`
  } catch {
    return '[invalid-url]'
  }
}
