import { dialog, shell, type BrowserWindow } from 'electron'
import { MediaError, type MediaService } from '@main/services/media/media-service'
import { IpcHandlerError } from '@main/ipc/create-handler'
import type { RegisterFn } from '@main/ipc/types'

export function registerMediaHandlers(
  register: RegisterFn,
  services: { media: MediaService; getMainWindow: () => BrowserWindow | null }
): void {
  const guard = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    try {
      return await fn()
    } catch (error) {
      if (error instanceof MediaError) {
        const code = error.code === 'INVALID_PATH' ? 'VALIDATION_ERROR' : 'NOT_FOUND'
        throw new IpcHandlerError(code, error.message)
      }
      throw error
    }
  }

  register('media:list-sources', ({ projectId }) =>
    guard(() => services.media.listSources(projectId))
  )
  register('media:add-source', async ({ projectId, kind }) => {
    const window = services.getMainWindow()
    const result = await dialog.showOpenDialog(window ?? undefined!, {
      title: kind === 'folder' ? 'Link a media folder' : 'Link media files',
      properties:
        kind === 'folder'
          ? ['openDirectory', 'multiSelections', 'dontAddToRecent']
          : ['openFile', 'multiSelections', 'dontAddToRecent']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return guard(() => services.media.addSources(projectId, kind, result.filePaths))
  })
  register('media:update-source', (input) => guard(() => services.media.updateSource(input)))
  register('media:remove-source', ({ id }) => guard(() => services.media.removeSource(id)))
  register('media:scan', ({ projectId }) => guard(() => services.media.scan(projectId)))
  register('media:open-file', async (ref) => {
    const file = await guard(() => services.media.resolveFile(ref))
    const error = await shell.openPath(file)
    if (error) throw new IpcHandlerError('NOT_FOUND', error)
  })
  register('media:reveal-file', async (ref) => {
    const file = await guard(() => services.media.resolveFile(ref))
    shell.showItemInFolder(file)
  })
  register('media:rename-files', ({ items }) => guard(() => services.media.renameFiles(items)))
  register('media:open-source', async ({ id }) => {
    const source = await guard(() => services.media.getSource(id))
    if (!source.exists) throw new IpcHandlerError('NOT_FOUND', 'Media source path not found')
    if (source.kind === 'file') {
      shell.showItemInFolder(source.path)
      return
    }
    const error = await shell.openPath(source.path)
    if (error) throw new IpcHandlerError('NOT_FOUND', error)
  })
}
