import { FolderError, type FolderService } from '@main/services/notes/folder-service'
import { NoteError, type NoteService } from '@main/services/notes/note-service'
import type { NoteHistoryService } from '@main/services/notes/note-history-service'
import type { ProjectService } from '@main/services/projects/project-service'
import { IpcHandlerError } from '@main/ipc/create-handler'
import type { RegisterFn } from '@main/ipc/types'

export function registerNoteHandlers(
  register: RegisterFn,
  services: {
    projects: ProjectService
    folders: FolderService
    notes: NoteService
    history: NoteHistoryService
  }
): void {
  const guard = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    try {
      return await fn()
    } catch (error) {
      if (error instanceof NoteError) {
        throw new IpcHandlerError(
          error.code === 'INVALID' ? 'VALIDATION_ERROR' : 'NOT_FOUND',
          error.message
        )
      }
      if (error instanceof FolderError) {
        throw new IpcHandlerError(
          error.code === 'NOT_FOUND' ? 'NOT_FOUND' : 'VALIDATION_ERROR',
          error.message
        )
      }
      throw error
    }
  }
  const requireProject = (projectId: string) => {
    if (!services.projects.get(projectId))
      throw new IpcHandlerError('NOT_FOUND', 'Project not found')
  }

  register('notes:tree', ({ projectId }) => {
    requireProject(projectId)
    return services.notes.tree(projectId)
  })
  register('notes:list-deleted', ({ projectId }) => {
    requireProject(projectId)
    return services.notes.listDeleted(projectId)
  })

  register('folders:create', (input) =>
    guard(() => {
      requireProject(input.projectId)
      return services.folders.create(input.projectId, input.parentId, input.name)
    })
  )
  register('folders:rename', ({ id, name }) =>
    guard(async () => {
      await services.notes.renameFolder(id, name)
      return services.folders.getDto(id)!
    })
  )
  register('folders:move', ({ id, parentId }) =>
    guard(async () => {
      await services.notes.moveFolder(id, parentId)
      return services.folders.getDto(id)!
    })
  )
  register('folders:delete', ({ id }) => guard(() => services.notes.deleteFolder(id)))

  register('notes:create', (input) =>
    guard(() => {
      requireProject(input.projectId)
      return services.notes.create({ ...input, reason: 'manual' })
    })
  )
  register('notes:update', ({ id, patch }) => guard(() => services.notes.update(id, patch)))
  register('notes:duplicate', ({ id }) => guard(() => services.notes.duplicate(id)))
  register('notes:delete', ({ id }) => guard(() => services.notes.softDelete(id)))
  register('notes:restore', ({ id }) => guard(() => services.notes.restore(id)))
  register('notes:purge', ({ id }) => guard(() => services.notes.purge(id)))
  register('notes:reorder', ({ projectId, orderedIds }) => {
    requireProject(projectId)
    services.notes.reorder(projectId, orderedIds)
  })
  register('notes:read', ({ id }) => guard(() => services.notes.read(id)))
  register('notes:save', (input) => guard(() => services.notes.save(input)))
  register('notes:search', ({ projectId, query, limit }) => {
    requireProject(projectId)
    return services.notes.search(projectId, query, limit)
  })
  register('notes:versions', ({ id }) =>
    guard(() => {
      services.notes.getRow(id)
      return services.history.list(id)
    })
  )
  register('notes:version-read', ({ id }) => guard(() => services.history.read(id)))
  register('notes:version-restore', ({ id }) => guard(() => services.notes.restoreVersion(id)))
}
