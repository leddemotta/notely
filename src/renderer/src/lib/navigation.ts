import type { NavigationItemId } from '@shared/constants/app'
import type { MessageKey } from '@/i18n/en'

export const NAV_LABEL_KEYS: Record<NavigationItemId, MessageKey> = {
  tasks: 'nav.tasks',
  projects: 'nav.projects',
  bookmarks: 'nav.bookmarks',
  'api-keys': 'nav.apiKeys',
  passwords: 'nav.passwords',
  settings: 'nav.settings'
}

/** Sidebar navigation icons use the brand color (the lighter sidebar primary in dark mode, for contrast). */
export const NAV_ICON_CLASS = 'text-primary dark:text-sidebar-primary size-4'
