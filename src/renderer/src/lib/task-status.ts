import type { TaskStatus } from '@shared/schemas/tasks'
import type { MessageKey } from '@/i18n/en'

/** `pending` is shown to the user as "Doing": it is the default and appears on Daily Tasks. */
export const TASK_STATUS_KEYS: Record<TaskStatus, MessageKey> = {
  pending: 'taskStatus.doing',
  todo: 'taskStatus.todo',
  completed: 'taskStatus.done'
}

export const TASK_STATUS_OPTIONS: TaskStatus[] = ['pending', 'todo', 'completed']

/** Column order of the Daily Tasks board: To do (backlog), Doing (the day), Done. */
export const BOARD_STATUS_ORDER: TaskStatus[] = ['todo', 'pending', 'completed']

/** Colour dot of each board column (Tailwind classes, light and dark). */
export const BOARD_STATUS_DOTS: Record<TaskStatus, string> = {
  todo: 'bg-muted-foreground/60',
  pending: 'bg-primary',
  completed: 'bg-emerald-600 dark:bg-emerald-400'
}
