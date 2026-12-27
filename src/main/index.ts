import {
  app,
  BrowserWindow,
  clipboard,
  nativeTheme,
  powerMonitor,
  safeStorage,
  session
} from 'electron'
import { join } from 'node:path'
import { homedir, userInfo } from 'node:os'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { APP_ID } from '@shared/constants/app'
import { openDatabase, type DatabaseHandle } from '@main/database/client'
import { SettingsService } from '@main/services/settings/settings-service'
import {
  buildDataPaths,
  ensureDataDirectories,
  resolveDataRoot
} from '@main/services/storage/data-paths'
import { ProjectRepository } from '@main/repositories/project-repository'
import { FolderRepository } from '@main/repositories/folder-repository'
import { NoteRepository } from '@main/repositories/note-repository'
import { ProjectService } from '@main/services/projects/project-service'
import { GENERAL_PROJECT_NAMES } from '@shared/constants/projects'
import { FolderService } from '@main/services/notes/folder-service'
import { NoteHistoryService } from '@main/services/notes/note-history-service'
import { NotePaths } from '@main/services/notes/note-paths'
import { NoteService } from '@main/services/notes/note-service'
import { NoteWatcher } from '@main/services/notes/note-watcher'
import { AssetService } from '@main/services/assets/asset-service'
import { Pandoc } from '@main/services/conversion/pandoc'
import { ConversionService } from '@main/services/conversion/conversion-service'
import { TaskRepository } from '@main/repositories/task-repository'
import { localToday, TaskService } from '@main/services/tasks/task-service'
import { QuickNoteRepository } from '@main/repositories/quick-note-repository'
import { QuickNoteService } from '@main/services/quick-notes/quick-note-service'
import { BookmarkRepository } from '@main/repositories/bookmark-repository'
import { BookmarkService } from '@main/services/bookmarks/bookmark-service'
import { MediaRepository } from '@main/repositories/media-repository'
import { MediaService } from '@main/services/media/media-service'
import { TranscriptionService } from '@main/services/speech/transcription-service'
import { VaultRepository } from '@main/repositories/vault-repository'
import { VaultService } from '@main/services/vault/vault-service'
import { SearchService } from '@main/services/search/search-service'
import { BackupService, applyPendingRestore } from '@main/services/backup/backup-service'
import { TemplateService } from '@main/services/templates/template-service'
import { AppTray } from '@main/window/tray'
import { TimerNotifier } from '@main/window/timer-notifier'
import { UpdateService, type Updater } from '@main/services/updates/update-service'
import { TagService } from '@main/services/tags/tag-service'
import { TagRepository } from '@main/repositories/tag-repository'
import { TaskAttachmentService } from '@main/services/tasks/task-attachment-service'
import { autoUpdater } from 'electron-updater'
import packageJson from '../../package.json'
import { registerIpcHandlers } from '@main/ipc/register'
import type { TrustedOrigins } from '@main/security/sender'
import { registerAssetProtocolHandler, registerAssetScheme } from '@main/security/asset-protocol'
import { createMainWindow, resolveRendererFile, sendToRenderer } from '@main/window/main-window'
import { QuickNoteWindow } from '@main/window/quick-note-window'
import type { IpcEventChannel, IpcEventPayload } from '@shared/ipc/contracts'
import { logger } from '@main/utils/logger'
import { McpTokenStore } from '@main/services/mcp/mcp-auth'
import { attachTextContextMenu } from '@main/window/text-context-menu'
import { CodexConfigurator, codexConfigPath } from '@main/services/mcp/codex-config'
import { testMcpConnection } from '@main/services/mcp/mcp-connection-test'
import { McpSession } from '@main/services/mcp/mcp-protocol'
import { MCP_TOOLS, type McpToolDeps } from '@main/services/mcp/mcp-tools'
import { McpService } from '@main/services/mcp/mcp-service'
import { MCP_PIPE_ENV, mcpPipeName } from '@shared/utils/mcp-config'

// Allows tests (and power users) to run against an isolated data directory.
if (process.env.NOTELY_USER_DATA) app.setPath('userData', process.env.NOTELY_USER_DATA)

let mainWindow: BrowserWindow | null = null
let database: DatabaseHandle | null = null
let settings: SettingsService | null = null
let watcher: NoteWatcher | null = null
let vault: VaultService | null = null
let tray: AppTray | null = null
let quickNoteWindow: QuickNoteWindow | null = null
let backupTimer: NodeJS.Timeout | null = null
let mcp: McpService | null = null
let isQuitting = false
const trustedWebContentsIds = new Set<number>()

const rendererUrl =
  is.dev && process.env.ELECTRON_RENDERER_URL ? process.env.ELECTRON_RENDERER_URL : undefined
const rendererFile = resolveRendererFile()

/** Sends an event to every trusted window (main and floating quick note), optionally but one. */
function broadcast<E extends IpcEventChannel>(
  channel: E,
  payload: IpcEventPayload<E>,
  exceptWebContentsId?: number
): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (window.isDestroyed()) continue
    const id = window.webContents.id
    if (id === exceptWebContentsId || !trustedWebContentsIds.has(id)) continue
    sendToRenderer(window, channel, payload)
  }
}

const origins = (): TrustedOrigins => ({
  devServerUrl: rendererUrl,
  rendererFile,
  trustedWebContentsIds
})

registerAssetScheme()

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) showMainWindow()
  })

  app
    .whenReady()
    .then(bootstrap)
    .catch((error) => {
      logger.error('Fatal error during startup', error)
      app.exit(1)
    })
}

async function bootstrap(): Promise<void> {
  electronApp.setAppUserModelId(APP_ID)

  const root = await resolveDataRoot(app.getPath('userData'))
  const paths = buildDataPaths(root)
  await ensureDataDirectories(paths)
  logger.attachToDirectory(paths.directories.logs)
  // A restore staged in the previous session is applied before anything opens the data.
  if (await applyPendingRestore(paths)) await ensureDataDirectories(paths)
  logger.info('Starting Notely', {
    version: app.isPackaged ? app.getVersion() : packageJson.version,
    dataRoot: paths.root
  })

  settings = new SettingsService(paths.settingsFile)
  await settings.load()
  nativeTheme.themeSource = settings.current.appearance.theme

  database = openDatabase({ path: paths.databaseFile })
  logger.info('Database ready', { ...database.info() })

  // Services
  const notePaths = new NotePaths(paths)
  const projectRepository = new ProjectRepository(database.db)
  const folderRepository = new FolderRepository(database.db)
  const noteRepository = new NoteRepository(database.db)
  const history = new NoteHistoryService(noteRepository, notePaths)
  const folders = new FolderService(folderRepository, notePaths)
  const notes = new NoteService(noteRepository, folderRepository, folders, history, notePaths)
  const tagService = new TagService(new TagRepository(database.db))
  const taskAttachments = new TaskAttachmentService(database.db, paths.directories.attachments)
  const projects = new ProjectService(projectRepository, noteRepository, notePaths, (ids) =>
    tagService.tagIdsFor('project', ids)
  )
  await projects.ensureGeneral(GENERAL_PROJECT_NAMES[settings.current.general.language])
  const media = new MediaService(new MediaRepository(database.db), projectRepository)
  const assets = new AssetService(notePaths, notes, media)
  const pandoc = new Pandoc()
  const conversion = new ConversionService(pandoc, notes, notePaths, paths)
  const tasks = new TaskService(
    new TaskRepository(database.db),
    projectRepository,
    noteRepository,
    {
      attachmentCounts: (ids) => taskAttachments.counts(ids),
      coverUrls: (ids) => taskAttachments.coverUrls(ids),
      tagIds: (ids) => tagService.tagIdsFor('task', ids),
      onDeleted: (ids) => {
        tagService.removeEntities('task', ids)
        void taskAttachments.removeTaskFolders(ids)
      },
      onDuplicated: (sourceId, copyId) =>
        tagService.setTags('task', copyId, tagService.tagIdsOf('task', sourceId))
    }
  )
  tasks.adoptOrphans()
  tagService.sweepOrphans()
  void taskAttachments
    .sweep()
    .catch((error: unknown) => logger.warn('Attachment sweep failed', { error: String(error) }))
  const quickNotes = new QuickNoteService(
    new QuickNoteRepository(database.db),
    projectRepository,
    notes
  )
  void pandoc.detect()

  const bookmarks = new BookmarkService(
    new BookmarkRepository(database.db),
    projectRepository,
    paths,
    (ids) => tagService.tagIdsFor('bookmark', ids),
    (id) => tagService.removeEntities('bookmark', [id])
  )
  // The speech model lives under userData (not the data root): it is a download, not user data.
  const speech = new TranscriptionService({
    cacheDir: join(app.getPath('userData'), 'models', 'whisper'),
    onProgress: (progress) => broadcast('speech:model-progress', progress)
  })

  const settingsService = settings
  vault = new VaultService({
    directory: paths.directories.vault,
    repository: new VaultRepository(database.db),
    device: {
      isAvailable: () => safeStorage.isAsyncEncryptionAvailable(),
      encrypt: (plain) => safeStorage.encryptStringAsync(plain),
      decrypt: async (data) => (await safeStorage.decryptStringAsync(data)).result
    },
    clipboard: {
      writeText: (text) => clipboard.writeText(text),
      readText: () => clipboard.readText(),
      clear: () => clipboard.clear()
    },
    security: () => settingsService.current.security
  })
  await vault.init()
  vault.startAutoLock()
  const vaultService = vault
  vault.subscribe((event) => sendToRenderer(mainWindow, 'vault:state-changed', event))
  powerMonitor.on('lock-screen', () => {
    if (settingsService.current.security.lockOnWindowsLock) vaultService.lock('system-lock')
  })
  powerMonitor.on('suspend', () => {
    if (settingsService.current.security.lockOnSuspend) vaultService.lock('suspend')
  })

  const liveDatabase = database
  const snapshotDatabase = async (file: string) => {
    await liveDatabase.sqlite.backup(file)
  }
  const backup = new BackupService({
    paths,
    snapshotDatabase,
    settings: () => settingsService.current.backup,
    appVersion: app.isPackaged ? app.getVersion() : packageJson.version
  })
  const templates = new TemplateService(paths.directories.templates)
  const runAutomaticBackup = () =>
    void backup.runAutomaticIfDue().catch((error) => logger.error('Automatic backup failed', error))
  setTimeout(runAutomaticBackup, 60_000).unref()
  backupTimer = setInterval(runAutomaticBackup, 3 * 60 * 60 * 1000)
  backupTimer.unref()

  quickNoteWindow = new QuickNoteWindow({
    settings,
    preloadPath: join(__dirname, '../preload/index.js'),
    rendererUrl,
    rendererFile,
    onCreated: (id) => trustedWebContentsIds.add(id),
    onClosed: (id) => trustedWebContentsIds.delete(id)
  })

  tray = new AppTray({
    open: () => showMainWindow(),
    newTask: () => {
      showMainWindow()
      sendToRenderer(mainWindow, 'app:command', { command: 'new-task' })
    },
    newQuickNote: () => quickNoteWindow?.open(),
    lockVault: () => vaultService.lock('manual'),
    quit: () => {
      isQuitting = true
      app.quit()
    }
  })
  const applySystemSettings = (next = settingsService.current) => {
    tray?.sync(next.general.minimizeToTray, next.general.language)
    // Spellcheck is switched for the whole session, so the setting applies without a restart.
    session.defaultSession.setSpellCheckerEnabled(next.editor.spellcheck)
    if (app.isPackaged) {
      app.setLoginItemSettings({ openAtLogin: next.general.startWithWindows })
    }
  }
  applySystemSettings()
  settingsService.subscribe((next, previous) => {
    if (
      next.general.minimizeToTray !== previous.general.minimizeToTray ||
      next.general.language !== previous.general.language ||
      next.general.startWithWindows !== previous.general.startWithWindows ||
      next.editor.spellcheck !== previous.editor.spellcheck
    ) {
      applySystemSettings(next)
    }
  })

  // Updates come from the public GitHub Releases (packaged builds only).
  if (app.isPackaged) {
    autoUpdater.logger = {
      info: (message: unknown) => logger.debug('Updater', { message: String(message) }),
      warn: (message: unknown) => logger.warn('Updater', { message: String(message) }),
      error: (message: unknown) => logger.warn('Updater error', { message: String(message) }),
      debug: () => undefined
    }
  }
  const updates = new UpdateService({
    updater: app.isPackaged ? (autoUpdater as unknown as Updater) : null,
    currentVersion: app.isPackaged ? app.getVersion() : packageJson.version,
    autoCheckEnabled: () => settingsService.current.updates.autoCheck,
    beforeInstall: () => {
      isQuitting = true
    }
  })
  updates.subscribe((state) => sendToRenderer(mainWindow, 'updates:state-changed', state))
  updates.startAutoCheck()
  if (process.env.NOTELY_UPDATE_SMOKE) {
    void updates.check().then((state) =>
      logger.info('Update smoke check', {
        status: state.status,
        available: state.availableVersion,
        error: state.error
      })
    )
  }

  registerAssetProtocolHandler(paths.directories.projects, paths.directories.favicons, {
    resolveMediaFile: (sourceId, relativePath) => media.resolvePreviewPath(sourceId, relativePath),
    resolveAttachment: (taskId, fileName) => taskAttachments.resolveAssetPath(taskId, fileName)
  })

  // AI agents (MCP): a local named pipe, only while enabled in Settings. The vault is not exposed.
  const searchService = new SearchService(database.db)
  const mcpDeps: McpToolDeps = {
    projects,
    tasks,
    notes,
    folders,
    quickNotes,
    bookmarks,
    search: searchService,
    tags: tagService,
    media,
    today: () => localToday(),
    onChange: ({ scope, projectId, noteId }) => {
      broadcast('data:changed', { scope, projectId: projectId ?? null })
      if (scope === 'quick-notes') broadcast('quick-notes:changed', {})
      // An open note changed by an agent shows the editor's "changed outside" prompt.
      if (scope === 'notes' && noteId && projectId) {
        broadcast('notes:external-change', { projectId, noteId, kind: 'modified' })
      }
    }
  }
  const protectionAvailable = await safeStorage.isAsyncEncryptionAvailable()
  const appVersion = app.isPackaged ? app.getVersion() : packageJson.version
  const mcpService = new McpService({
    tokens: new McpTokenStore(join(paths.directories.settings, 'mcp-token.enc'), {
      isAvailable: () => protectionAvailable,
      encrypt: (plain) => safeStorage.encryptStringAsync(plain),
      decrypt: async (data) => (await safeStorage.decryptStringAsync(data)).result
    }),
    pipePath: process.env[MCP_PIPE_ENV] || mcpPipeName(safeUsername()),
    bridgePath: mcpBridgePath(),
    protectionAvailable: () => protectionAvailable,
    createSession: () =>
      new McpSession({
        tools: MCP_TOOLS,
        deps: mcpDeps,
        version: appVersion,
        onToolCall: (name, ok) => logger.debug('MCP tool call', { tool: name, ok })
      }),
    tools: MCP_TOOLS.map(({ name, title, description, readOnly }) => ({
      name,
      title,
      description,
      readOnly
    })),
    codex: new CodexConfigurator(codexConfigPath(process.env, homedir())),
    testConnection: testMcpConnection,
    log: (message, details) => logger.info(message, details)
  })
  mcp = mcpService
  mcpService.subscribe((state) => broadcast('mcp:state-changed', state))
  void mcpService.apply(settingsService.current.mcp.enabled)
  settingsService.subscribe((next, previous) => {
    if (next.mcp.enabled !== previous.mcp.enabled) void mcpService.apply(next.mcp.enabled)
  })

  const timerNotifier = new TimerNotifier(() => showMainWindow())
  registerIpcHandlers({
    getMainWindow: () => mainWindow,
    settings,
    database,
    paths,
    origins,
    projects,
    folders,
    notes,
    history,
    notePaths,
    assets,
    conversion,
    tasks,
    taskAttachments,
    tags: tagService,
    onTimersExpired: (expired) => {
      const current = settings?.current.general
      if (current?.timerNotifications) timerNotifier.notify(expired, current.language)
    },
    quickNotes,
    quickNoteWindow: {
      open: () => quickNoteWindow?.open(),
      setOnTop: (value) => quickNoteWindow?.setOnTop(value) ?? value,
      onChanged: (senderId) => broadcast('quick-notes:changed', {}, senderId)
    },
    bookmarks,
    media,
    speech,
    vault,
    search: searchService,
    updates,
    mcp: {
      mcp: mcpService,
      writeClipboard: (text) => clipboard.writeText(text)
    },
    productivity: {
      backup,
      templates,
      snapshotDatabase,
      relaunch: () => {
        isQuitting = true
        app.relaunch()
        app.quit()
      }
    }
  })

  watcher = new NoteWatcher(paths.directories.projects, notes)
  watcher.subscribe((event) => sendToRenderer(mainWindow, 'notes:external-change', event))
  watcher.start()
  const activeWatcher = watcher
  notePaths.handleReleaser = {
    release: (path) => activeWatcher.release(path),
    restore: (path) => activeWatcher.restore(path)
  }

  app.on('browser-window-created', (_event, window) => {
    // `zoom: true` only stops the helper from swallowing Ctrl+- and Ctrl+Shift+=, which the note
    // editor uses for its own zoom. The default menu must not get them: it would zoom the whole
    // window. Ctrl+0 stays with the menu when the page leaves it, so a zoomed window can be reset.
    optimizer.watchWindowShortcuts(window, { zoom: true })
    const { webContents } = window
    webContents.on('before-input-event', (_input, input) => {
      const zooms = ['Minus', 'Equal', 'NumpadAdd', 'NumpadSubtract'].includes(input.code)
      webContents.setIgnoreMenuShortcuts(zooms && (input.control || input.meta))
    })
    attachTextContextMenu(webContents, () => settings?.current.general.language ?? 'en')
  })

  // Never allow a renderer that is not ours to be created.
  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-attach-webview', (event) => event.preventDefault())
  })

  createWindow()

  // Test hook: quit automatically after N ms (used by scripts that measure shutdown behaviour).
  // It also logs how many elements the renderer drew, which lets installer smoke tests confirm the
  // packaged UI actually loads (e.g. with the hardened Electron fuses).
  if (process.env.NOTELY_AUTOQUIT_MS) {
    setTimeout(() => {
      void (async () => {
        const rendered = await mainWindow?.webContents
          .executeJavaScript('document.querySelectorAll("#root *").length')
          .catch(() => -1)
        logger.info('Smoke check', { renderedElements: Number(rendered ?? -1) })
        app.quit()
      })()
    }, Number(process.env.NOTELY_AUTOQUIT_MS))
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
}

/** The Windows account name, for the per-user pipe name. */
function safeUsername(): string {
  try {
    return userInfo().username
  } catch {
    return 'user'
  }
}

/**
 * The bridge MCP clients launch with Node: shipped next to the app (`resources/mcp`, outside the
 * asar archive) in the installed app, and in the repository during development.
 */
function mcpBridgePath(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'mcp', 'notely-mcp.cjs')
    : // `out/main` → the repository's `resources/` (getAppPath is `out/main` when Electron is
      // started on the built file, as the e2e tests do).
      join(__dirname, '..', '..', 'resources', 'mcp', 'notely-mcp.cjs')
}

function showMainWindow(): void {
  if (!mainWindow) {
    createWindow()
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function createWindow(): void {
  if (!settings) throw new Error('Settings not initialised')
  mainWindow = createMainWindow({
    settings,
    preloadPath: join(__dirname, '../preload/index.js'),
    rendererUrl,
    rendererFile
  })
  // Only the main window may call IPC (hidden helper windows, e.g. PDF export, are not trusted).
  const webContentsId = mainWindow.webContents.id
  trustedWebContentsIds.add(webContentsId)
  mainWindow.on('closed', () => trustedWebContentsIds.delete(webContentsId))
  mainWindow.on('close', (event) => {
    if (!isQuitting && tray?.active && settings?.current.general.minimizeToTray) {
      // Hidden windows leave the taskbar; the tray icon brings the window back.
      event.preventDefault()
      mainWindow?.hide()
      tray.notifyHidden(settings.current.general.language)
    }
  })
  mainWindow.on('minimize', () => {
    if (settings?.current.security.lockOnMinimize) vault?.lock('minimize')
  })
  mainWindow.on('closed', () => {
    // Closing Notely for real also closes the floating quick note window.
    quickNoteWindow?.close()
    mainWindow = null
  })
}

app.on('window-all-closed', () => {
  logger.debug('All windows closed')
  app.quit()
})

app.on('before-quit', () => {
  isQuitting = true
  logger.info('Shutting down')
  tray?.destroy()
  tray = null
  if (backupTimer) clearInterval(backupTimer)
  void watcher?.stop()
  watcher = null
  vault?.dispose()
  vault = null
  void mcp?.dispose()
  mcp = null
})

app.on('will-quit', () => {
  // better-sqlite3 closes synchronously; settings writes are atomic, so an in-flight write at most
  // loses the very last window-geometry update and never corrupts the file.
  database?.close()
  database = null
  logger.debug('Database closed')
})

app.on('quit', (_event, exitCode) => {
  logger.debug('Quit', { exitCode })
})
