import type { MessageKey } from '@/i18n/en'
import type { ProjectStatus } from '@shared/schemas/projects'

export const STATUS_KEYS: Record<ProjectStatus, MessageKey> = {
  active: 'status.active',
  paused: 'status.paused',
  completed: 'status.completed',
  archived: 'status.archived'
}

export const STATUS_BADGE: Record<ProjectStatus, 'default' | 'secondary' | 'outline' | 'ghost'> = {
  active: 'default',
  paused: 'secondary',
  completed: 'outline',
  archived: 'ghost'
}
