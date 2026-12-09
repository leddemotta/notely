import {
  QuickNoteError,
  type QuickNoteService
} from '@main/services/quick-notes/quick-note-service'
import { IpcHandlerError } from '@main/ipc/create-handler'
import type { RegisterFn } from '@main/ipc/types'

export interface QuickNoteHandlerServices {
  quickNotes: QuickNoteService
  /** A window changed the quick notes; the others reload their list. */
  onChanged?: (senderWebContentsId: number) => void
  openWindow?: () => void
  setWindowOnTop?: (value: boolean) => boolean
}

export function registerQuickNoteHandlers(
  register: RegisterFn,
  services: QuickNoteHandlerServices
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

  const notify = <T>(senderId: number, result: T): T => {
    services.onChanged?.(senderId)
    return result
  }

  register('quick-notes:list', () => services.quickNotes.list())
  register('quick-notes:create', async (input, event) =>
    notify(event.sender.id, await guard(() => services.quickNotes.create(input)))
  )
  register('quick-notes:update', async (input, event) =>
    notify(event.sender.id, await guard(() => services.quickNotes.update(input)))
  )
  register('quick-notes:delete', async ({ id }, event) =>
    notify(event.sender.id, await guard(() => services.quickNotes.delete(id)))
  )
  register('quick-notes:transfer-to-note', async (input, event) =>
    notify(event.sender.id, await guard(() => services.quickNotes.transferToNote(input)))
  )
  register('quick-notes:open-window', () => {
    services.openWindow?.()
  })
  register('quick-notes:set-window-on-top', (value) => services.setWindowOnTop?.(value) ?? value)
}
