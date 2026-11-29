import { BookmarkError, type BookmarkService } from '@main/services/bookmarks/bookmark-service'
import { IpcHandlerError } from '@main/ipc/create-handler'
import type { RegisterFn } from '@main/ipc/types'

export function registerBookmarkHandlers(
  register: RegisterFn,
  services: { bookmarks: BookmarkService }
): void {
  const guard = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    try {
      return await fn()
    } catch (error) {
      if (error instanceof BookmarkError) {
        const code =
          error.code === 'NOT_FOUND'
            ? 'NOT_FOUND'
            : error.code === 'DUPLICATE'
              ? 'CONFLICT'
              : 'VALIDATION_ERROR'
        throw new IpcHandlerError(
          code,
          error.message,
          error.duplicateId ? { duplicateId: error.duplicateId } : undefined
        )
      }
      throw error
    }
  }

  register('bookmarks:list', (query) => services.bookmarks.list(query))
  register('bookmarks:check-duplicate', ({ url }) =>
    guard(() => ({ duplicate: services.bookmarks.findDuplicate(url) }))
  )
  register('bookmarks:create', (input) => guard(() => services.bookmarks.create(input)))
  register('bookmarks:update', (input) => guard(() => services.bookmarks.update(input)))
  register('bookmarks:refresh', ({ id }) => guard(() => services.bookmarks.refreshMetadata(id)))
  register('bookmarks:delete', ({ id }) => guard(() => services.bookmarks.delete(id)))
  register('bookmarks:reorder', ({ orderedIds }) => services.bookmarks.reorder(orderedIds))
  register('categories:list', () => services.bookmarks.listCategories())
  register('categories:create', ({ name }) => guard(() => services.bookmarks.createCategory(name)))
  register('categories:update', ({ id, patch }) =>
    guard(() => services.bookmarks.updateCategory(id, patch))
  )
  register('categories:delete', ({ id }) => guard(() => services.bookmarks.deleteCategory(id)))
}
