import type { UpdateState } from '@shared/schemas/updates'
import { logger } from '@main/utils/logger'

/**
 * Application updates from the public GitHub Releases of the project (electron-updater).
 *
 * - Only the main process talks to GitHub: it downloads `latest.yml`, then the installer, over
 *   HTTPS, and electron-updater verifies the installer's SHA-512 against `latest.yml`.
 * - Nothing about the user or their data is sent; the request is a plain download.
 * - Checks run at startup and every few hours when "Check for updates automatically" is on, and
 *   on demand from Settings › About. Downloading and installing always need a user action.
 */

export interface UpdateInfoLike {
  version: string
  releaseNotes?: string | Array<{ note: string | null }> | null
  releaseDate?: string
}

export interface ProgressLike {
  percent: number
}

/** The subset of electron-updater's `autoUpdater` this service uses (injectable for tests). */
export interface Updater {
  autoDownload: boolean
  autoInstallOnAppQuit: boolean
  on(event: 'checking-for-update', listener: () => void): unknown
  on(event: 'update-available', listener: (info: UpdateInfoLike) => void): unknown
  on(event: 'update-not-available', listener: (info: UpdateInfoLike) => void): unknown
  on(event: 'download-progress', listener: (progress: ProgressLike) => void): unknown
  on(event: 'update-downloaded', listener: (info: UpdateInfoLike) => void): unknown
  on(event: 'error', listener: (error: Error) => void): unknown
  checkForUpdates(): Promise<unknown>
  downloadUpdate(): Promise<unknown>
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void
}

export interface UpdateServiceOptions {
  /** Null when updates are not supported (development build). */
  updater: Updater | null
  currentVersion: string
  autoCheckEnabled: () => boolean
  /** Called right before quitting to install, so the app can skip close-to-tray. */
  beforeInstall?: () => void
  now?: () => number
}

const MAX_NOTES = 4000

/** Turns GitHub's HTML release notes into short plain text (never rendered as HTML). */
export function plainReleaseNotes(notes: UpdateInfoLike['releaseNotes']): string | null {
  if (!notes) return null
  const raw = Array.isArray(notes) ? notes.map((item) => item.note ?? '').join('\n\n') : notes
  const text = raw
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|h[1-6]|div)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (text.length === 0) return null
  return text.length > MAX_NOTES ? `${text.slice(0, MAX_NOTES)}…` : text
}

/** Keeps error messages short and free of local paths. */
function shortError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  const firstLine = message.split('\n')[0].replace(/[A-Za-z]:\\[^\s'"]+/g, '<path>')
  return firstLine.length > 200 ? `${firstLine.slice(0, 200)}…` : firstLine
}

type Listener = (state: UpdateState) => void

export class UpdateService {
  private state: UpdateState
  private readonly listeners = new Set<Listener>()
  private timer: NodeJS.Timeout | null = null
  private startupTimer: NodeJS.Timeout | null = null
  private checking: Promise<UpdateState> | null = null
  private readonly now: () => number

  constructor(private readonly options: UpdateServiceOptions) {
    this.now = options.now ?? Date.now
    this.state = {
      status: options.updater ? 'idle' : 'unsupported',
      currentVersion: options.currentVersion,
      availableVersion: null,
      releaseNotes: null,
      releaseDate: null,
      progress: null,
      error: null,
      lastCheckedAt: null
    }
    const updater = options.updater
    if (!updater) return
    updater.autoDownload = false
    updater.autoInstallOnAppQuit = true
    updater.on('checking-for-update', () => this.set({ status: 'checking', error: null }))
    updater.on('update-available', (info) =>
      this.set({
        status: 'available',
        availableVersion: info.version,
        releaseNotes: plainReleaseNotes(info.releaseNotes),
        releaseDate: info.releaseDate ?? null,
        lastCheckedAt: this.now()
      })
    )
    updater.on('update-not-available', () =>
      this.set({ status: 'not-available', availableVersion: null, lastCheckedAt: this.now() })
    )
    updater.on('download-progress', (progress) =>
      this.set({
        status: 'downloading',
        progress: Math.max(0, Math.min(100, Math.round(progress.percent)))
      })
    )
    updater.on('update-downloaded', (info) =>
      this.set({ status: 'downloaded', availableVersion: info.version, progress: 100 })
    )
    updater.on('error', (error) => {
      logger.warn('Update error', { error: shortError(error) })
      this.set({ status: 'error', error: shortError(error), progress: null })
    })
  }

  get current(): UpdateState {
    return this.state
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private set(patch: Partial<UpdateState>): void {
    this.state = { ...this.state, ...patch }
    for (const listener of this.listeners) listener(this.state)
  }

  /** Asks the feed for a newer version. Concurrent calls share the same request. */
  check(): Promise<UpdateState> {
    const updater = this.options.updater
    if (!updater) return Promise.resolve(this.state)
    if (this.state.status === 'downloading' || this.state.status === 'downloaded') {
      return Promise.resolve(this.state)
    }
    if (!this.checking) {
      this.set({ status: 'checking', error: null })
      this.checking = updater
        .checkForUpdates()
        .then(() => this.state)
        .catch((error: unknown) => {
          this.set({ status: 'error', error: shortError(error), lastCheckedAt: this.now() })
          return this.state
        })
        .finally(() => {
          this.checking = null
        })
    }
    return this.checking
  }

  async download(): Promise<UpdateState> {
    const updater = this.options.updater
    if (!updater || this.state.status !== 'available') return this.state
    this.set({ status: 'downloading', progress: 0, error: null })
    try {
      await updater.downloadUpdate()
    } catch (error) {
      this.set({ status: 'error', error: shortError(error), progress: null })
    }
    return this.state
  }

  /** Quits and runs the downloaded installer, then relaunches the app. */
  install(): void {
    const updater = this.options.updater
    if (!updater || this.state.status !== 'downloaded') return
    logger.info('Installing update', { version: this.state.availableVersion })
    this.options.beforeInstall?.()
    updater.quitAndInstall(false, true)
  }

  /** Automatic checks: once right after startup (a few seconds, so the window is up), then every `intervalMs`. */
  startAutoCheck(startupDelayMs = 3_000, intervalMs = 6 * 60 * 60 * 1000): void {
    if (!this.options.updater) return
    this.stopAutoCheck()
    const run = () => {
      if (this.options.autoCheckEnabled()) void this.check()
    }
    this.startupTimer = setTimeout(run, startupDelayMs)
    this.startupTimer.unref?.()
    this.timer = setInterval(run, intervalMs)
    this.timer.unref?.()
  }

  stopAutoCheck(): void {
    if (this.startupTimer) clearTimeout(this.startupTimer)
    if (this.timer) clearInterval(this.timer)
    this.startupTimer = null
    this.timer = null
  }
}
