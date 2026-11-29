import { app, dialog, shell, type BrowserWindow } from 'electron'
import type { SettingsService } from '@main/services/settings/settings-service'
import { isSafeLocalPath, type DataPaths } from '@main/services/storage/data-paths'
import { BackupError, type BackupService } from '@main/services/backup/backup-service'
import { RelocateError, relocateDataRoot } from '@main/services/storage/relocate-data'
import {
  TemplateError,
  renderTemplate,
  type TemplateService
} from '@main/services/templates/template-service'
import type { NoteService } from '@main/services/notes/note-service'
import type { ProjectService } from '@main/services/projects/project-service'
import { IpcHandlerError } from '@main/ipc/create-handler'
import type { RegisterFn } from '@main/ipc/types'

export interface ProductivityDeps {
  getMainWindow: () => BrowserWindow | null
  settings: SettingsService
  paths: DataPaths
  backup: BackupService
  templates: TemplateService
  notes: NoteService
  projects: ProjectService
  snapshotDatabase: (file: string) => Promise<void>
  /** Called before a relaunch so the app quits cleanly. */
  relaunch: () => void
}

/** Backup/restore, data directory relocation, templates and relaunch. */
export function registerProductivityHandlers(register: RegisterFn, deps: ProductivityDeps): void {
  const window = () => deps.getMainWindow() ?? undefined!

  const guard = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    try {
      return await fn()
    } catch (error) {
      if (error instanceof BackupError || error instanceof RelocateError) {
        throw new IpcHandlerError('VALIDATION_ERROR', error.message)
      }
      if (error instanceof TemplateError) {
        throw new IpcHandlerError(
          error.code === 'NOT_FOUND'
            ? 'NOT_FOUND'
            : error.code === 'READ_ONLY'
              ? 'FORBIDDEN'
              : 'VALIDATION_ERROR',
          error.message
        )
      }
      throw error
    }
  }

  // ---- Backup ----

  register('backup:overview', async () => ({
    directory: deps.backup.directory(),
    backups: await deps.backup.list(),
    restorePending: await deps.backup.hasStagedRestore()
  }))

  register('backup:create', () => guard(() => deps.backup.create('manual')))

  register('backup:restore', ({ name }) =>
    guard(async () => {
      let file = name ? deps.backup.resolveByName(name) : undefined
      if (!file) {
        const result = await dialog.showOpenDialog(window(), {
          title: 'Restore Notely backup',
          defaultPath: deps.backup.directory(),
          properties: ['openFile'],
          filters: [{ name: 'Notely backup', extensions: ['zip'] }]
        })
        if (result.canceled || !result.filePaths[0]) return null
        file = result.filePaths[0]
      }
      const manifest = await deps.backup.stageRestore(file)
      return { createdAt: manifest.createdAt, appVersion: manifest.appVersion }
    })
  )

  register('backup:cancel-restore', () => deps.backup.cancelStagedRestore())

  register('backup:choose-location', () =>
    guard(async () => {
      const result = await dialog.showOpenDialog(window(), {
        title: 'Backup location',
        properties: ['openDirectory', 'createDirectory']
      })
      const folder = result.filePaths[0]
      if (result.canceled || !folder) return null
      if (!isSafeLocalPath(folder)) throw new BackupError('Choose a folder on a local drive')
      await deps.settings.update({ backup: { location: folder } })
      return { location: folder }
    })
  )

  register('backup:reset-location', async () => {
    await deps.settings.update({ backup: { location: null } })
  })

  register('backup:open-folder', async () => {
    const error = await shell.openPath(deps.backup.directory())
    if (error) throw new IpcHandlerError('NOT_FOUND', error)
  })

  // ---- Data directory ----

  register('storage:change-data-directory', () =>
    guard(async () => {
      const result = await dialog.showOpenDialog(window(), {
        title: 'New data directory',
        properties: ['openDirectory', 'createDirectory']
      })
      if (result.canceled || !result.filePaths[0]) return null
      const root = await relocateDataRoot({
        paths: deps.paths,
        target: result.filePaths[0],
        userDataPath: app.getPath('userData'),
        snapshotDatabase: deps.snapshotDatabase
      })
      return { root }
    })
  )

  register('app:relaunch', () => {
    deps.relaunch()
  })

  // ---- Templates ----

  register('templates:list', ({ locale }) => deps.templates.list(locale))
  register('templates:save', ({ name, content }) => guard(() => deps.templates.save(name, content)))
  register('templates:delete', ({ id }) => guard(() => deps.templates.delete(id)))
  register('templates:apply', (input) =>
    guard(async () => {
      const project = deps.projects.get(input.projectId)
      if (!project) throw new IpcHandlerError('NOT_FOUND', 'Project not found')
      const template = await deps.templates.get(input.templateId, input.locale)
      const content = renderTemplate(template.content, {
        title: input.title,
        project: project.name,
        now: new Date(),
        locale: input.locale
      })
      return deps.notes.create({
        projectId: input.projectId,
        folderId: input.folderId,
        title: input.title,
        content
      })
    })
  )
}
