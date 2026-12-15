/**
 * Directory layout of the Notely data root (see docs/STORAGE.md).
 * Every key maps to a path relative to the data root.
 */
export const DATA_DIRECTORIES = {
  database: 'database',
  projects: 'projects',
  vault: 'vault',
  bookmarks: 'bookmarks',
  favicons: 'bookmarks/favicons',
  templates: 'templates',
  history: 'history',
  backups: 'backups',
  settings: 'settings',
  logs: 'logs',
  /** Soft-deleted projects, folders and notes wait here until purged. */
  trash: 'trash',
  /** Files attached to tasks: `attachments/tasks/<taskId>/<uuid>.<ext>`. */
  attachments: 'attachments'
} as const

export type DataDirectoryKey = keyof typeof DATA_DIRECTORIES

export const DATABASE_FILE_NAME = 'notely.sqlite'
export const SETTINGS_FILE_NAME = 'settings.json'
export const DATA_LOCATION_FILE_NAME = 'data-location.json'
export const LOG_FILE_NAME = 'notely.log'
export const REFERENCE_DOCX_FILE_NAME = 'reference.docx'

/** Sub-directories created inside every project directory. */
export const PROJECT_SUBDIRECTORIES = ['logo', 'notes', 'assets', 'originals'] as const
export type ProjectSubdirectory = (typeof PROJECT_SUBDIRECTORIES)[number]

export const NOTE_FILE_EXTENSION = '.md'

/** Custom protocol that serves project assets (images, logos) to the renderer. */
export const ASSET_PROTOCOL = 'notely-asset'

/** Hard limits that keep the renderer and the filesystem safe. */
export const LIMITS = {
  noteContentBytes: 8 * 1024 * 1024,
  assetBytes: 25 * 1024 * 1024,
  importBytes: 50 * 1024 * 1024,
  noteVersionsPerNote: 100,
  autosaveSnapshotIntervalMs: 2 * 60 * 1000
} as const
