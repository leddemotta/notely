import {
  QuickNoteError,
  type QuickNoteService
} from '@main/services/quick-notes/quick-note-service'
import { IpcHandlerError } from '@main/ipc/create-handler'
import type { RegisterFn } from '@main/ipc/types'

export function registerQuickNoteHandlers(
  register: RegisterFn,
  services: { quickNotes: QuickNoteService }
): void {
  const guard = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    try {
      return await fn()
    } catch (error) {
      if (error instanceof QuickNoteError) {
        throw new IpcHandlerError(
          error.code === 'NOT_FOUND' ? 'NOT_FOUND' : 'VALIDATION_ERROR',
          error.message
        )
      }
      throw error
    }
  }

  register('quick-notes:list', () => services.quickNotes.list())
  register('quick-notes:create', (input) => guard(() => services.quickNotes.create(input)))
  register('quick-notes:update', (input) => guard(() => services.quickNotes.update(input)))
  register('quick-notes:delete', ({ id }) => guard(() => services.quickNotes.delete(id)))
  register('quick-notes:transfer-to-note', (input) =>
    guard(() => services.quickNotes.transferToNote(input))
  )
}
