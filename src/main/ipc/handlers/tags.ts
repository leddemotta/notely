import { TagError, type TagService } from '@main/services/tags/tag-service'
import { IpcHandlerError } from '@main/ipc/create-handler'
import type { RegisterFn } from '@main/ipc/types'

export function tagGuard<T>(fn: () => T): T {
  try {
    return fn()
  } catch (error) {
    if (error instanceof TagError) {
      throw new IpcHandlerError(
        error.code === 'NOT_FOUND'
          ? 'NOT_FOUND'
          : error.code === 'CONFLICT'
            ? 'CONFLICT'
            : 'VALIDATION_ERROR',
        error.message
      )
    }
    throw error
  }
}

export function registerTagHandlers(
  register: RegisterFn,
  services: {
    tags: TagService
    /** The entity must exist before tags are put on it. */
    exists: (target: 'task' | 'project' | 'bookmark', id: string) => boolean
  }
): void {
  const { tags } = services
  register('tags:list', () => tags.list())
  register('tags:create', (input) => tagGuard(() => tags.create(input)))
  register('tags:update', (input) => tagGuard(() => tags.update(input)))
  register('tags:delete', ({ id }) => tagGuard(() => tags.delete(id)))
  register('tags:set', ({ target, id, tagIds }) =>
    tagGuard(() => {
      if (!services.exists(target, id)) throw new TagError('NOT_FOUND', 'Item not found')
      return tags.setTags(target, id, tagIds)
    })
  )
}
