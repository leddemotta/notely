import type { TaskPriority } from '@shared/schemas/tasks'
import type { MessageKey } from '@/i18n/en'

export const PRIORITY_KEYS: Record<TaskPriority, MessageKey> = {
  low: 'priority.low',
  medium: 'priority.medium',
  high: 'priority.high'
}
