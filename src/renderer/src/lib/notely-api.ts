import type { NotelyApi } from '../../../preload/index.d'
import { applySettingsPatch, DEFAULT_SETTINGS, type AppSettings } from '@shared/schemas/settings'

/**
 * Access point for the preload bridge.
 *
 * When the renderer is opened outside Electron (plain browser during UI work), a memory-only
 * fallback keeps the shell functional. Data namespaces reject every call with a clear error.
 */
function createFallbackApi(): NotelyApi {
  let settings: AppSettings = DEFAULT_SETTINGS
  const noop = () => () => undefined
  const unavailable = <T extends object>(name: string): T =>
    new Proxy({} as T, {
      get: (_target, property) => {
        if (typeof property !== 'string') return undefined
        if (property.startsWith('on')) return noop
        return () =>
          Promise.reject(new Error(`${name}.${property} is only available inside Notely`))
      }
    })
  return {
    app: {
      relaunch: async () => undefined,
      onCommand: noop,
      getInfo: async () => ({
        name: 'Notely',
        version: '0.1.0-browser',
        author: 'Leds Soft',
        isPackaged: false,
        platform: 'browser',
        arch: 'n/a',
        versions: { electron: 'n/a', chrome: 'n/a', node: 'n/a', sqlite: 'n/a' },
        paths: { dataRoot: 'n/a', database: 'n/a', settingsFile: 'n/a', logs: 'n/a' },
        database: { appliedMigrations: 0, journalMode: 'n/a', fts5: false }
      })
    },
    window: {
      minimize: async () => undefined,
      toggleMaximize: async () => ({ isMaximized: false, isFullScreen: false, isFocused: true }),
      close: async () => undefined,
      getState: async () => ({ isMaximized: false, isFullScreen: false, isFocused: true }),
      editAction: async () => undefined,
      onStateChanged: noop
    },
    settings: {
      get: async () => settings,
      update: async (patch) => {
        settings = applySettingsPatch(settings, patch)
        return settings
      },
      reset: async () => {
        settings = DEFAULT_SETTINGS
        return settings
      },
      onChanged: noop
    },
    shell: {
      openExternal: async (url) => {
        window.open(url, '_blank', 'noopener,noreferrer')
      },
      openLocation: async () => undefined,
      openProjectFolder: async () => undefined
    },
    storage: {
      changeDataDirectory: async () => null,
      getUsage: async () => ({ totalBytes: 0, directories: [] })
    },
    system: {
      onThemeChanged: noop
    },
    projects: {
      ...unavailable<NotelyApi['projects']>('projects'),
      list: async () => []
    },
    folders: unavailable<NotelyApi['folders']>('folders'),
    notes: unavailable<NotelyApi['notes']>('notes'),
    tasks: {
      ...unavailable<NotelyApi['tasks']>('tasks'),
      list: async () => [],
      summary: async () => ({ pendingToday: 0, completedToday: 0, overdue: 0, openByProject: {} }),
      days: async () => ({ past: [], upcoming: [] })
    },
    tags: { ...unavailable<NotelyApi['tags']>('tags'), list: async () => [] },
    quickNotes: {
      ...unavailable<NotelyApi['quickNotes']>('quickNotes'),
      list: async () => []
    },
    search: {
      global: async () => ({ notes: [], projects: [], tasks: [], bookmarks: [] })
    },
    updates: (() => {
      const state = {
        status: 'unsupported' as const,
        currentVersion: 'browser',
        availableVersion: null,
        releaseNotes: null,
        releaseDate: null,
        progress: null,
        error: null,
        lastCheckedAt: null
      }
      return {
        getState: async () => state,
        check: async () => state,
        download: async () => state,
        install: async () => undefined,
        onStateChanged: noop
      }
    })(),
    backup: {
      ...unavailable<NotelyApi['backup']>('backup'),
      overview: async () => ({ directory: 'n/a', backups: [], restorePending: false })
    },
    templates: { ...unavailable<NotelyApi['templates']>('templates'), list: async () => [] },
    vault: {
      ...unavailable<NotelyApi['vault']>('vault'),
      status: async () => ({
        initialized: false,
        locked: true,
        pinEnabled: false,
        pinAvailable: false,
        retryAfterMs: 0,
        recoveryKeyEnabled: false
      }),
      activity: async () => undefined,
      listIndex: async () => ({ available: false, entries: [] }),
      onStateChanged: () => () => undefined
    },
    speech: {
      ...unavailable<NotelyApi['speech']>('speech'),
      modelStatus: async () => ({ modelId: 'n/a', downloaded: false, loaded: false })
    },
    bookmarks: { ...unavailable<NotelyApi['bookmarks']>('bookmarks'), list: async () => [] },
    categories: { ...unavailable<NotelyApi['categories']>('categories'), list: async () => [] },
    media: {
      ...unavailable<NotelyApi['media']>('media'),
      listSources: async () => [],
      scan: async () => ({ sources: [], files: [], truncated: false, scannedAt: Date.now() })
    },
    assets: { ...unavailable<NotelyApi['assets']>('assets'), pathForFile: () => '' },
    mcp: {
      ...unavailable<NotelyApi['mcp']>('mcp'),
      getState: async () => ({
        enabled: false,
        status: 'off',
        clients: 0,
        error: null,
        hasToken: false,
        protectionAvailable: false,
        bridgePath: '',
        pipeName: '',
        connectedClients: []
      }),
      listTools: async () => []
    },
    data: { onChanged: noop },
    documents: {
      ...unavailable<NotelyApi['documents']>('documents'),
      status: async () => ({
        pandocAvailable: false,
        pandocVersion: null,
        pandocPath: null,
        importFormats: [],
        exportFormats: []
      })
    }
  }
}

export const isElectron = typeof window !== 'undefined' && typeof window.notely !== 'undefined'

export const notely: NotelyApi = isElectron ? window.notely : createFallbackApi()
