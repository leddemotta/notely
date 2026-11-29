/**
 * Decides whether an IPC message comes from a renderer frame we trust.
 * Pure function so it can be unit tested without Electron.
 */
export interface SenderDescriptor {
  /** URL of the frame that sent the message (`event.senderFrame.url`). */
  frameUrl: string | undefined
  /** True when the frame is the top-level frame of the window. */
  isMainFrame: boolean
  /** The id of the WebContents that sent the message. */
  webContentsId: number
}

export interface TrustedOrigins {
  /** Dev server URL (e.g. http://localhost:5173) when running under electron-vite dev. */
  devServerUrl?: string
  /** Absolute path of the packaged renderer entry (out/renderer/index.html). */
  rendererFile?: string
  /** WebContents ids created by this application. */
  trustedWebContentsIds: ReadonlySet<number>
}

export function isTrustedSender(sender: SenderDescriptor, origins: TrustedOrigins): boolean {
  if (!sender.isMainFrame) return false
  if (!origins.trustedWebContentsIds.has(sender.webContentsId)) return false
  if (!sender.frameUrl) return false

  let url: URL
  try {
    url = new URL(sender.frameUrl)
  } catch {
    return false
  }

  if (origins.devServerUrl) {
    try {
      const dev = new URL(origins.devServerUrl)
      if (url.protocol === dev.protocol && url.host === dev.host) return true
    } catch {
      // ignore malformed dev url
    }
  }

  if (url.protocol === 'file:' && origins.rendererFile) {
    const decoded = decodeURIComponent(url.pathname).replace(/^\/([a-zA-Z]:)/, '$1')
    return normalizePath(decoded) === normalizePath(origins.rendererFile)
  }

  return false
}

function normalizePath(path: string): string {
  return path.replace(/\\/g, '/').toLowerCase()
}
