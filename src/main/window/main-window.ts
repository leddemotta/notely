import { BrowserWindow, nativeTheme, screen, type Rectangle } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { is } from '@electron-toolkit/utils'
import { TITLE_BAR_HEIGHT } from '@shared/constants/app'
import type { IpcEventChannel, IpcEventPayload } from '@shared/ipc/contracts'
import type { AppSettings } from '@shared/schemas/settings'
import { resolveTheme, THEME_FRAME_COLORS, type ResolvedTheme } from '@shared/utils/theme'
import type { SettingsService } from '@main/services/settings/settings-service'
import { hardenWindow } from '@main/security/window-security'
import { logger } from '@main/utils/logger'
import icon from '../../../resources/icon.png?asset'

export interface MainWindowOptions {
  settings: SettingsService
  preloadPath: string
  rendererUrl?: string
  rendererFile: string
}

export function currentResolvedTheme(settings: AppSettings): ResolvedTheme {
  return resolveTheme(settings.appearance.theme, nativeTheme.shouldUseDarkColors)
}

export function sendToRenderer<E extends IpcEventChannel>(
  window: BrowserWindow | null,
  channel: E,
  payload: IpcEventPayload<E>
): void {
  if (!window || window.isDestroyed()) return
  window.webContents.send(channel, payload)
}

function fitToDisplay(bounds: AppSettings['window']['bounds']): Partial<Rectangle> {
  const area = screen.getPrimaryDisplay().workAreaSize
  const width = Math.min(bounds.width, area.width)
  const height = Math.min(bounds.height, area.height)
  if (bounds.x === undefined || bounds.y === undefined) return { width, height }
  const visible = screen.getAllDisplays().some((display) => {
    const { x, y, width: w, height: h } = display.workArea
    return bounds.x! >= x - 50 && bounds.y! >= y - 50 && bounds.x! < x + w && bounds.y! < y + h
  })
  return visible ? { x: bounds.x, y: bounds.y, width, height } : { width, height }
}

export function createMainWindow(options: MainWindowOptions): BrowserWindow {
  const settings = options.settings.current
  const theme = currentResolvedTheme(settings)
  const frame = THEME_FRAME_COLORS[theme]

  const window = new BrowserWindow({
    ...fitToDisplay(settings.window.bounds),
    minWidth: 960,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: frame.background,
    icon,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: frame.background,
      symbolColor: frame.symbol,
      height: TITLE_BAR_HEIGHT
    },
    webPreferences: {
      preload: options.preloadPath,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
      spellcheck: settings.editor.spellcheck,
      devTools: is.dev
    }
  })

  const allowedOrigins = options.rendererUrl
    ? [new URL(options.rendererUrl).origin]
    : [pathToFileURL(options.rendererFile).href]
  hardenWindow(window, allowedOrigins)
  window.webContents.on('render-process-gone', (_event, details) =>
    logger.error('Renderer process gone', { reason: details.reason })
  )
  window.webContents.on('preload-error', (_event, path, error) =>
    logger.error('Preload failed', { path, error: error.message })
  )

  window.once('ready-to-show', () => {
    if (settings.window.bounds.isMaximized) window.maximize()
    window.show()
  })

  const emitState = () =>
    sendToRenderer(window, 'window:state-changed', {
      isMaximized: window.isMaximized(),
      isFullScreen: window.isFullScreen(),
      isFocused: window.isFocused()
    })
  window.on('maximize', emitState)
  window.on('unmaximize', emitState)
  window.on('enter-full-screen', emitState)
  window.on('leave-full-screen', emitState)
  window.on('focus', emitState)
  window.on('blur', emitState)

  // Persist window geometry (debounced) as a device preference.
  let persistTimer: NodeJS.Timeout | undefined
  const persistBounds = () => {
    clearTimeout(persistTimer)
    persistTimer = setTimeout(() => {
      if (window.isDestroyed()) return
      const isMaximized = window.isMaximized()
      const bounds = isMaximized ? window.getNormalBounds() : window.getBounds()
      void options.settings
        .update({ window: { bounds: { ...bounds, isMaximized } } })
        .catch((error) => logger.error('Failed to persist window bounds', error))
    }, 400)
  }
  window.on('resize', persistBounds)
  window.on('move', persistBounds)
  window.on('maximize', persistBounds)
  window.on('unmaximize', persistBounds)

  // Keep the native frame in sync with the theme.
  const applyFrameTheme = () => {
    if (window.isDestroyed()) return
    const resolved = currentResolvedTheme(options.settings.current)
    const colors = THEME_FRAME_COLORS[resolved]
    window.setBackgroundColor(colors.background)
    window.setTitleBarOverlay({
      color: colors.background,
      symbolColor: colors.symbol,
      height: TITLE_BAR_HEIGHT
    })
  }
  const unsubscribeSettings = options.settings.subscribe((next, previous) => {
    if (next.appearance.theme !== previous.appearance.theme) {
      nativeTheme.themeSource = next.appearance.theme
      applyFrameTheme()
    }
  })
  const onNativeThemeUpdated = () => {
    applyFrameTheme()
    sendToRenderer(window, 'system:theme-changed', {
      shouldUseDarkColors: nativeTheme.shouldUseDarkColors
    })
  }
  nativeTheme.on('updated', onNativeThemeUpdated)
  window.on('closed', () => {
    unsubscribeSettings()
    nativeTheme.off('updated', onNativeThemeUpdated)
    clearTimeout(persistTimer)
  })

  if (options.rendererUrl) void window.loadURL(options.rendererUrl)
  else void window.loadFile(options.rendererFile)

  return window
}

export function resolveRendererFile(): string {
  return join(__dirname, '../renderer/index.html')
}
