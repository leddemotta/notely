import type { TaskPriority } from '@shared/schemas/tasks'
import type { Translate } from '@/i18n'
import type { MessageKey } from '@/i18n/en'

export const PRIORITY_KEYS: Record<TaskPriority, MessageKey> = {
  low: 'priority.low',
  medium: 'priority.medium',
  high: 'priority.high'
}

export const PRIORITY_STYLES: Record<TaskPriority, string> = {
  high: 'text-destructive',
  medium: 'text-amber-600 dark:text-amber-400',
  low: 'text-muted-foreground'
}

/** Filled chip colours (task view), readable in the light and dark themes. */
export const PRIORITY_CHIP_STYLES: Record<TaskPriority, string> = {
  high: 'border-transparent bg-red-500/12 text-red-700 dark:text-red-300',
  medium: 'border-transparent bg-amber-500/15 text-amber-800 dark:text-amber-300',
  low: 'border-transparent bg-blue-500/12 text-blue-700 dark:text-blue-300'
}

export const PRIORITY_OPTIONS: Array<TaskPriority | null> = [null, 'low', 'medium', 'high']

export function priorityLabel(t: Translate, priority: TaskPriority | null): string {
  return priority ? t(PRIORITY_KEYS[priority]) : t('priority.none')
}
