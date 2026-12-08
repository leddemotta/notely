import type { Task } from '@shared/schemas/tasks'
import { TaskError, type TaskService } from '@main/services/tasks/task-service'
import { IpcHandlerError } from '@main/ipc/create-handler'
import type { RegisterFn } from '@main/ipc/types'

export function registerTaskHandlers(
  register: RegisterFn,
  services: {
    tasks: TaskService
    /** Called with the quick tasks whose timer just ran out (desktop notification). */
    onTimersExpired?: (tasks: Task[]) => void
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

  register('tasks:list', (query) => services.tasks.list(query))
  register('tasks:create', (input) => guard(() => services.tasks.create(input)))
  register('tasks:update', (input) => guard(() => services.tasks.update(input)))
  register('tasks:toggle', ({ id }) => guard(() => services.tasks.toggle(id)))
  register('tasks:delete', ({ id }) => guard(() => services.tasks.delete(id)))
  register('tasks:duplicate', ({ id, scheduledDate }) =>
    guard(() => services.tasks.duplicate(id, scheduledDate))
  )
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
}
