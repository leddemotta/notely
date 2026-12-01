import type { TaskStatus } from '@shared/schemas/tasks'
import type { MessageKey } from '@/i18n/en'

/** `pending` is shown to the user as "Doing": it is the default and appears on Daily Tasks. */
export const TASK_STATUS_KEYS: Record<TaskStatus, MessageKey> = {
  pending: 'taskStatus.doing',
  todo: 'taskStatus.todo',
  completed: 'taskStatus.done'
}

export const TASK_STATUS_OPTIONS: TaskStatus[] = ['pending', 'todo', 'completed']
