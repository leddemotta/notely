import { app, BrowserWindow, ipcMain, shell, type IpcMainInvokeEvent } from 'electron'
import { APP_AUTHOR, APP_NAME } from '@shared/constants/app'
import { DATA_DIRECTORIES, type DataDirectoryKey } from '@shared/constants/storage'
import { ipcContracts, type IpcChannel, type WindowState } from '@shared/ipc/contracts'
import { isAllowedExternalUrl } from '@shared/utils/url'
import type { Task } from '@shared/schemas/tasks'
import type { DatabaseHandle } from '@main/database/client'
import type { SettingsService } from '@main/services/settings/settings-service'
import {
  isSafeLocalDirectory,
  measureDirectory,
  type DataPaths
} from '@main/services/storage/data-paths'
import type { TrustedOrigins } from '@main/security/sender'
import type { ProjectService } from '@main/services/projects/project-service'
import type { FolderService } from '@main/services/notes/folder-service'
import type { NoteService } from '@main/services/notes/note-service'
import type { NoteHistoryService } from '@main/services/notes/note-history-service'
import type { NotePaths } from '@main/services/notes/note-paths'
import type { AssetService } from '@main/services/assets/asset-service'
import type { ConversionService } from '@main/services/conversion/conversion-service'
import type { TaskService } from '@main/services/tasks/task-service'
import type { QuickNoteService } from '@main/services/quick-notes/quick-note-service'
import type { BookmarkService } from '@main/services/bookmarks/bookmark-service'
import type { MediaService } from '@main/services/media/media-service'
import type { TranscriptionService } from '@main/services/speech/transcription-service'
import type { VaultService } from '@main/services/vault/vault-service'
import type { SearchService } from '@main/services/search/search-service'
import type { UpdateService } from '@main/services/updates/update-service'
import { registerProductivityHandlers, type ProductivityDeps } from './handlers/productivity'
import { logger } from '@main/utils/logger'
import { createIpcHandler, IpcHandlerError, type HandlerImplementation } from './create-handler'
import { registerProjectHandlers } from './handlers/projects'
import { registerNoteHandlers } from './handlers/notes'
import { registerDocumentHandlers } from './handlers/documents'
import { registerTaskHandlers } from './handlers/tasks'
import { registerQuickNoteHandlers } from './handlers/quick-notes'
import { registerBookmarkHandlers } from './handlers/bookmarks'
import { registerMediaHandlers } from './handlers/media'
import { registerSpeechHandlers } from './handlers/speech'
import { registerVaultHandlers } from './handlers/vault'
import { registerTagHandlers } from './handlers/tags'
import type { TagService } from '@main/services/tags/tag-service'
import type { TaskAttachmentService } from '@main/services/tasks/task-attachment-service'
import { registerMcpHandlers, type McpHandlerServices } from './handlers/mcp'
import packageJson from '../../../package.json'

export interface IpcDependencies {
  getMainWindow: () => BrowserWindow | null
  settings: SettingsService
  database: DatabaseHandle
  paths: DataPaths
  origins: () => TrustedOrigins
  projects: ProjectService
  folders: FolderService
  notes: NoteService
  history: NoteHistoryService
  notePaths: NotePaths
  assets: AssetService
  conversion: ConversionService
  tasks: TaskService
  /** Images attached to tasks (absent in some unit tests). */
  taskAttachments?: TaskAttachmentService
  /** Shared tags of tasks, projects, bookmarks and vault entries (absent in some unit tests). */
  tags?: TagService
  /** Desktop notification for quick tasks whose timer ran out. */
  onTimersExpired?: (tasks: Task[]) => void
  quickNotes: QuickNoteService
  /** Floating quick note window and cross-window refresh (see `QuickNoteWindow`). */
  quickNoteWindow?: {
    open: () => void
    setOnTop: (value: boolean) => boolean
    onChanged: (senderWebContentsId: number) => void
  }
  bookmarks: BookmarkService
  media: MediaService
  speech: TranscriptionService
  vault: VaultService
  search: SearchService
  updates: UpdateService
  /** AI agents (local MCP pipe). Absent in tests that do not need it. */
  mcp?: McpHandlerServices
  productivity: Omit<
    ProductivityDeps,
    'getMainWindow' | 'settings' | 'paths' | 'notes' | 'projects'
  >
}

export function getWindowState(window: BrowserWindow | null): WindowState {
  return {
    isMaximized: window?.isMaximized() ?? false,
    isFullScreen: window?.isFullScreen() ?? false,
    isFocused: window?.isFocused() ?? false
  }
}

export function registerIpcHandlers(deps: IpcDependencies): void {
  /** Window controls act on the window that asked (the main or the floating quick note window). */
  const senderWindow = (event: IpcMainInvokeEvent): BrowserWindow | null =>
    BrowserWindow.fromWebContents(event.sender) ?? deps.getMainWindow()

  const register = <C extends IpcChannel>(channel: C, implementation: HandlerImplementation<C>) => {
    ipcMain.handle(
      channel,
      createIpcHandler(channel, implementation, {
        origins: deps.origins,
        onError: (failedChannel, error) => logger.error(`IPC ${failedChannel} failed`, error)
      })
    )
  }

  register('app:get-info', () => {
    const info = deps.database.info()
    return {
      name: APP_NAME,
      // app.getVersion() returns Electron's own version when the app is not packaged.
      version: app.isPackaged ? app.getVersion() : packageJson.version,
      author: APP_AUTHOR,
      isPackaged: app.isPackaged,
      platform: process.platform,
      arch: process.arch,
      versions: {
        electron: process.versions.electron,
        chrome: process.versions.chrome,
        node: process.versions.node,
        sqlite: info.sqliteVersion
      },
      paths: {
        dataRoot: deps.paths.root,
        database: deps.paths.databaseFile,
        settingsFile: deps.paths.settingsFile,
        logs: deps.paths.directories.logs
      },
      database: {
        appliedMigrations: info.appliedMigrations,
        journalMode: info.journalMode,
        fts5: info.fts5
      }
    }
  })

  register('window:minimize', (_input, event) => {
    senderWindow(event)?.minimize()
  })

  register('window:toggle-maximize', (_input, event) => {
    const window = senderWindow(event)
    if (window) {
      if (window.isMaximized()) window.unmaximize()
      else window.maximize()
    }
    return getWindowState(window)
  })

  register('window:close', (_input, event) => {
    senderWindow(event)?.close()
  })

  register('window:get-state', (_input, event) => getWindowState(senderWindow(event)))

  register('window:edit-action', (action, event) => {
    const contents = senderWindow(event)?.webContents
    if (!contents || contents.isDestroyed()) return
    contents[action]()
  })

  register('settings:get', () => deps.settings.current)
  register('settings:update', (patch) => deps.settings.update(patch))
  register('settings:reset', () => deps.settings.reset())

  register('shell:open-external', async (url) => {
    if (!isAllowedExternalUrl(url)) {
      throw new IpcHandlerError('FORBIDDEN', 'Only http, https and mailto links can be opened')
    }
    await shell.openExternal(url)
  })

  register('shell:open-location', async (location) => {
    const target =
      location === 'dataRoot'
        ? deps.paths.root
        : location === 'logs'
          ? deps.paths.directories.logs
          : location === 'templates'
            ? deps.paths.directories.templates
            : (() => {
                const location = deps.settings.current.backup.location
                return location && isSafeLocalDirectory(location)
                  ? location
                  : deps.paths.directories.backups
              })()
    const error = await shell.openPath(target)
    if (error) throw new IpcHandlerError('NOT_FOUND', error)
  })

  register('shell:open-project-folder', async ({ projectId }) => {
    if (!deps.projects.get(projectId)) throw new IpcHandlerError('NOT_FOUND', 'Project not found')
    const error = await shell.openPath(deps.notePaths.projectDir(projectId))
    if (error) throw new IpcHandlerError('NOT_FOUND', error)
  })

  register('storage:get-usage', async () => {
    const keys = Object.keys(DATA_DIRECTORIES) as DataDirectoryKey[]
    const directories = await Promise.all(
      keys.map(async (key) => {
        const path = deps.paths.directories[key]
        const usage = await measureDirectory(path)
        return { key, path, bytes: usage.bytes, files: usage.files }
      })
    )
    // `favicons` lives inside `bookmarks`; avoid counting it twice in the total.
    const totalBytes = directories
      .filter((entry) => entry.key !== 'favicons')
      .reduce((sum, entry) => sum + entry.bytes, 0)
    return { totalBytes, directories }
  })

  registerProjectHandlers(register, {
    projects: deps.projects,
    getMainWindow: deps.getMainWindow,
    onDeleted: (id) => deps.tags?.removeEntities('project', [id])
  })
  registerNoteHandlers(register, {
    projects: deps.projects,
    folders: deps.folders,
    notes: deps.notes,
    history: deps.history
  })
  registerTaskHandlers(register, {
    tasks: deps.tasks,
    onTimersExpired: deps.onTimersExpired,
    attachments: deps.taskAttachments,
    getMainWindow: deps.getMainWindow
  })
  registerQuickNoteHandlers(register, {
    quickNotes: deps.quickNotes,
    onChanged: deps.quickNoteWindow?.onChanged,
    openWindow: deps.quickNoteWindow?.open,
    setWindowOnTop: deps.quickNoteWindow?.setOnTop
  })
  registerBookmarkHandlers(register, { bookmarks: deps.bookmarks })
  registerMediaHandlers(register, { media: deps.media, getMainWindow: deps.getMainWindow })
  registerSpeechHandlers(register, { speech: deps.speech })
  registerVaultHandlers(register, {
    vault: deps.vault,
    getMainWindow: deps.getMainWindow,
    validTagIds: deps.tags ? (ids) => deps.tags!.validIds(ids) : undefined
  })
  if (deps.tags) {
    registerTagHandlers(register, {
      tags: deps.tags,
      exists: (target, id) => {
        try {
          if (target === 'task') return deps.tasks.get(id) !== null
          if (target === 'project') return deps.projects.get(id) !== null
          return deps.bookmarks.get(id) !== null
        } catch {
          return false
        }
      }
    })
  }
  register('search:global', (input) => deps.search.search(input))
  if (deps.mcp) registerMcpHandlers(register, deps.mcp)
  register('updates:get-state', () => deps.updates.current)
  register('updates:check', () => deps.updates.check())
  register('updates:download', () => deps.updates.download())
  register('updates:install', () => deps.updates.install())
  registerProductivityHandlers(register, {
    ...deps.productivity,
    getMainWindow: deps.getMainWindow,
    settings: deps.settings,
    paths: deps.paths,
    notes: deps.notes,
    projects: deps.projects
  })
  registerDocumentHandlers(register, {
    projects: deps.projects,
    notes: deps.notes,
    assets: deps.assets,
    conversion: deps.conversion,
    media: deps.media,
    getMainWindow: deps.getMainWindow
  })

  logger.info('IPC handlers registered', { count: Object.keys(ipcContracts).length })
}
