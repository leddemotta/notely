export const APP_NAME = 'Notely'
export const APP_AUTHOR = 'Leds Soft'
export const APP_ID = 'com.ledssoft.notely'

/** Default route loaded when the application starts (Daily Tasks). */
export const DEFAULT_ROUTE = '/tasks'

/** Height of the custom title bar and of the native window-controls overlay, in pixels. */
export const TITLE_BAR_HEIGHT = 44

export const NAVIGATION_ITEMS = [
  { id: 'tasks', label: 'Daily Tasks', path: '/tasks' },
  { id: 'projects', label: 'Projects', path: '/projects' },
  { id: 'bookmarks', label: 'Bookmarks', path: '/bookmarks' },
  { id: 'api-keys', label: 'API Keys', path: '/api-keys' },
  { id: 'passwords', label: 'Passwords', path: '/passwords' },
  { id: 'settings', label: 'Settings', path: '/settings' }
] as const

export type NavigationItemId = (typeof NAVIGATION_ITEMS)[number]['id']
