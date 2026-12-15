import { dialog, shell, type BrowserWindow } from 'electron'
import type { Task } from '@shared/schemas/tasks'
import { TaskError, type TaskService } from '@main/services/tasks/task-service'
import {
  TaskAttachmentError,
  type TaskAttachmentService
} from '@main/services/tasks/task-attachment-service'
import { IpcHandlerError } from '@main/ipc/create-handler'
import type { RegisterFn } from '@main/ipc/types'

export function registerTaskHandlers(
  register: RegisterFn,
  services: {
    tasks: TaskService
    /** Called with the quick tasks whose timer just ran out (desktop notification). */
    onTimersExpired?: (tasks: Task[]) => void
    attachments?: TaskAttachmentService
    getMainWindow?: () => BrowserWindow | null
  }
): void {
  const guard = <T>(fn: () => T): T => {
    try {
      return fn()
    } catch (error) {
      if (error instanceof TaskError) {
        throw new IpcHandlerError(
          error.code === 'NOT_FOUND' ? 'NOT_FOUND' : 'VALIDATION_ERROR',
          error.message
        )
      }
      throw error
    }
  }
  const attachmentGuard = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    try {
      return await fn()
    } catch (error) {
      if (error instanceof TaskAttachmentError) {
        throw new IpcHandlerError(
          error.code === 'NOT_FOUND' ? 'NOT_FOUND' : 'VALIDATION_ERROR',
          error.message,
          { attachmentCode: error.code }
        )
      }
      throw error
    }
  }

  register('tasks:list', (query) => services.tasks.list(query))
  register('tasks:create', (input) => guard(() => services.tasks.create(input)))
  register('tasks:update', (input) => guard(() => services.tasks.update(input)))
  register('tasks:toggle', ({ id }) => guard(() => services.tasks.toggle(id)))
  register('tasks:delete', ({ id }) => guard(() => services.tasks.delete(id)))
  register('tasks:duplicate', async ({ id, scheduledDate }) => {
    const copy = guard(() => services.tasks.duplicate(id, scheduledDate))
    if (!services.attachments) return copy
    await services.attachments.copy(id, copy.id)
    return services.tasks.get(copy.id)
  })
  register('tasks:reorder', ({ date, orderedIds }) => services.tasks.reorder(date, orderedIds))
  register('tasks:reschedule', ({ ids, to }) => ({ count: services.tasks.reschedule(ids, to) }))
  register('tasks:carry-over', ({ today }) => ({ count: services.tasks.carryOver(today) }))
  register('tasks:clear-completed', ({ date }) => ({ count: services.tasks.clearCompleted(date) }))
  register('tasks:summary', ({ today }) => services.tasks.summary(today))
  register('tasks:days', ({ today }) => ({
    past: services.tasks.history(today),
    upcoming: services.tasks.upcoming(today)
  }))
  register('tasks:calendar', ({ from, to }) => services.tasks.calendar(from, to))
  register('tasks:timer', (input) => guard(() => services.tasks.timer(input)))
  register('tasks:expire-timers', () => {
    const expired = services.tasks.expireTimers()
    if (expired.length > 0) services.onTimersExpired?.(expired)
    return { expired, nextEndsAt: services.tasks.nextTimerEnd() }
  })

  const attachments = services.attachments
  if (!attachments) return
  register('tasks:attachments', ({ taskId }) => attachments.list(taskId))
  register('tasks:attachment-add', (input) => attachmentGuard(() => attachments.add(input)))
  register('tasks:attachment-pick', async ({ taskId }) => {
    guard(() => services.tasks.get(taskId))
    const window = services.getMainWindow?.() ?? null
    const options: Electron.OpenDialogOptions = {
      title: 'Attach images',
      properties: ['openFile', 'multiSelections', 'dontAddToRecent'],
      filters: [
        { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'avif'] }
      ]
    }
    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return []
    return attachmentGuard(() => attachments.addFiles(taskId, result.filePaths))
  })
  register('tasks:attachment-remove', ({ id }) => attachmentGuard(() => attachments.remove(id)))
  register('tasks:attachment-open', async ({ id }) => {
    const file = await attachmentGuard(() => attachments.resolvePath(id))
    const error = await shell.openPath(file)
    if (error) throw new IpcHandlerError('NOT_FOUND', 'The image could not be opened')
  })
}
