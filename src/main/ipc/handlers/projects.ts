import { dialog, type BrowserWindow } from 'electron'
import {
  ProjectNotFoundError,
  ProtectedProjectError,
  type ProjectService
} from '@main/services/projects/project-service'
import { IpcHandlerError } from '@main/ipc/create-handler'
import type { RegisterFn } from '@main/ipc/types'

export function registerProjectHandlers(
  register: RegisterFn,
  services: {
    projects: ProjectService
    getMainWindow: () => BrowserWindow | null
    /** A project was deleted: drop its tag links. */
    onDeleted?: (id: string) => void
  }
): void {
  const guard = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    try {
      return await fn()
    } catch (error) {
      if (error instanceof ProjectNotFoundError)
        throw new IpcHandlerError('NOT_FOUND', error.message)
      if (error instanceof ProtectedProjectError)
        throw new IpcHandlerError('FORBIDDEN', error.message)
      throw error
    }
  }

  register('projects:list', (query) => services.projects.list(query.includeArchived))
  register('projects:get', ({ id }) => services.projects.get(id))
  register('projects:create', (input) => services.projects.create(input))
  register('projects:update', (input) => guard(() => services.projects.update(input)))
  register('projects:delete', async ({ id }) => {
    await guard(() => services.projects.delete(id))
    services.onDeleted?.(id)
  })
  register('projects:remove-logo', ({ id }) => guard(() => services.projects.removeLogo(id)))
  register('projects:pick-logo', async ({ id }) => {
    const window = services.getMainWindow()
    const result = await dialog.showOpenDialog(window ?? undefined!, {
      title: 'Choose a logo',
      properties: ['openFile'],
      filters: [
        { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'bmp'] }
      ]
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return guard(() => services.projects.setLogo(id, result.filePaths[0]))
  })
}
