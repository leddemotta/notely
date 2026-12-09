import { BrowserWindow, screen } from 'electron'
import { pathToFileURL } from 'node:url'
import { is } from '@electron-toolkit/utils'
import type { AppSettings } from '@shared/schemas/settings'
import { THEME_FRAME_COLORS } from '@shared/utils/theme'
import type { SettingsService } from '@main/services/settings/settings-service'
import { hardenWindow } from '@main/security/window-security'
import { logger } from '@main/utils/logger'
import { currentResolvedTheme, sendToRenderer } from './main-window'
import icon from '../../../resources/icon.png?asset'

/** Hash route the renderer shows in the floating window. */
export const QUICK_NOTE_WINDOW_ROUTE = '/quick-note-window'

const DEFAULT_SIZE = { width: 400, height: 340 }
const MIN_SIZE = { width: 300, height: 220 }

export interface QuickNoteWindowOptions {
  settings: SettingsService
  preloadPath: string
  rendererUrl?: string
  rendererFile: string
  /** Called with the WebContents id when the window is created and destroyed (IPC trust list). */
  onCreated: (webContentsId: number) => void
  onClosed: (webContentsId: number) => void
}

/** Saved bounds only when they are still on a connected display (a monitor may be gone). */
function savedBounds(settings: AppSettings): Partial<Electron.Rectangle> {
  const bounds = settings.window.quickNoteBounds
  if (!bounds) return DEFAULT_SIZE
  const visible = screen.getAllDisplays().some(({ workArea }) => {
    return (
      bounds.x >= workArea.x - 50 &&
      bounds.y >= workArea.y - 50 &&
      bounds.x < workArea.x + workArea.width &&
      bounds.y < workArea.y + workArea.height
    )
  })
  return visible ? bounds : { width: bounds.width, height: bounds.height }
}

/**
 * A small, independent window for writing a quick note next to another application (a browser,
 * an editor). It loads the same renderer on its own route, is trusted for IPC like the main
 * window, stays on top while pinned and remembers where it was.
 */
export class QuickNoteWindow {
  private window: BrowserWindow | null = null

  constructor(private readonly options: QuickNoteWindowOptions) {}

  get current(): BrowserWindow | null {
    return this.window && !this.window.isDestroyed() ? this.window : null
  }

  open(): void {
    const existing = this.current
    if (existing) {
      if (existing.isMinimized()) existing.restore()
      existing.show()
      existing.focus()
      return
    }
    this.create()
  }

  setOnTop(value: boolean): boolean {
    this.current?.setAlwaysOnTop(value, 'floating')
    void this.options.settings
      .update({ window: { quickNoteOnTop: value } })
      .catch((error) => logger.error('Failed to save the quick note window pin', error))
    return value
  }

  close(): void {
    this.current?.close()
  }

  private create(): void {
    const { settings } = this.options
    const theme = currentResolvedTheme(settings.current)
    const window = new BrowserWindow({
      ...savedBounds(settings.current),
      minWidth: MIN_SIZE.width,
      minHeight: MIN_SIZE.height,
      show: false,
      autoHideMenuBar: true,
      backgroundColor: THEME_FRAME_COLORS[theme].background,
      icon,
      titleBarStyle: 'hidden',
      alwaysOnTop: settings.current.window.quickNoteOnTop,
      minimizable: true,
      maximizable: false,
      fullscreenable: false,
      webPreferences: {
        preload: this.options.preloadPath,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webviewTag: false,
        spellcheck: true,
        devTools: is.dev
      }
    })
    this.window = window
    if (settings.current.window.quickNoteOnTop) window.setAlwaysOnTop(true, 'floating')

    const allowedOrigins = this.options.rendererUrl
      ? [new URL(this.options.rendererUrl).origin]
      : [pathToFileURL(this.options.rendererFile).href]
    hardenWindow(window, allowedOrigins)

    const webContentsId = window.webContents.id
    this.options.onCreated(webContentsId)
    window.once('ready-to-show', () => window.show())

    let persistTimer: NodeJS.Timeout | undefined
    const persistBounds = () => {
      clearTimeout(persistTimer)
      persistTimer = setTimeout(() => {
        if (window.isDestroyed()) return
        const { x, y, width, height } = window.getBounds()
        void settings
          .update({ window: { quickNoteBounds: { x, y, width, height } } })
          .catch((error) => logger.error('Failed to save the quick note window bounds', error))
      }, 400)
    }
    window.on('resize', persistBounds)
    window.on('move', persistBounds)

    // Theme and language follow the main window: forward appearance/general changes.
    const unsubscribe = settings.subscribe((next, previous) => {
      if (window.isDestroyed()) return
      // Sections are rebuilt on every update, so compare their content.
      const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
      if (!same(next.appearance, previous.appearance) || !same(next.general, previous.general)) {
        window.setBackgroundColor(THEME_FRAME_COLORS[currentResolvedTheme(next)].background)
        sendToRenderer(window, 'settings:changed', next)
      }
    })

    window.on('closed', () => {
      clearTimeout(persistTimer)
      unsubscribe()
      this.options.onClosed(webContentsId)
      if (this.window === window) this.window = null
    })

    if (this.options.rendererUrl) {
      void window.loadURL(`${this.options.rendererUrl}#${QUICK_NOTE_WINDOW_ROUTE}`)
    } else {
      void window.loadFile(this.options.rendererFile, { hash: QUICK_NOTE_WINDOW_ROUTE })
    }
  }
}
