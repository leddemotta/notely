import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'
import {
  ipcContracts,
  ipcEvents,
  type IpcChannel,
  type IpcEventChannel,
  type IpcEventPayload,
  type IpcInput,
  type IpcOutput
} from '@shared/ipc/contracts'
import { NotelyIpcError, type IpcResult } from '@shared/types/ipc'

/**
 * The only bridge between the renderer and the main process.
 *
 * - `ipcRenderer` is never exposed; each method maps to exactly one whitelisted channel.
 * - Inputs are validated here for fast feedback and re-validated in the main process.
 * - Event subscriptions are limited to the channels declared in `ipcEvents`.
 */

async function invoke<C extends IpcChannel>(
  channel: C,
  input?: IpcInput<C>
): Promise<IpcOutput<C>> {
  const contract = ipcContracts[channel]
  const parsed = contract.input.safeParse(input)
  if (!parsed.success) {
    throw new NotelyIpcError({
      code: 'VALIDATION_ERROR',
      message: `Invalid payload for ${channel}`,
      details: parsed.error.issues
    })
  }
  const result = (await ipcRenderer.invoke(channel, parsed.data)) as IpcResult<IpcOutput<C>>
  if (!result.ok) throw new NotelyIpcError(result.error)
  return result.data
}

function subscribe<E extends IpcEventChannel>(
  channel: E,
  listener: (payload: IpcEventPayload<E>) => void
): () => void {
  const schema = ipcEvents[channel]
  const wrapped = (_event: IpcRendererEvent, payload: unknown) => {
    const parsed = schema.safeParse(payload)
    if (parsed.success) listener(parsed.data as IpcEventPayload<E>)
  }
  ipcRenderer.on(channel, wrapped)
  return () => ipcRenderer.removeListener(channel, wrapped)
}

/** Builds a method bound to one channel. */
const method =
  <C extends IpcChannel>(channel: C) =>
  (input: IpcInput<C>) =>
    invoke(channel, input)
const methodNoInput =
  <C extends IpcChannel>(channel: C) =>
  () =>
    invoke(channel)

const notelyApi = {
  app: {
    getInfo: methodNoInput('app:get-info'),
    relaunch: methodNoInput('app:relaunch'),
    onCommand: (listener: (payload: IpcEventPayload<'app:command'>) => void) =>
      subscribe('app:command', listener)
  },
  window: {
    minimize: methodNoInput('window:minimize'),
    toggleMaximize: methodNoInput('window:toggle-maximize'),
    close: methodNoInput('window:close'),
    getState: methodNoInput('window:get-state'),
    editAction: method('window:edit-action'),
    onStateChanged: (listener: (payload: IpcEventPayload<'window:state-changed'>) => void) =>
      subscribe('window:state-changed', listener)
  },
  settings: {
    get: methodNoInput('settings:get'),
    update: method('settings:update'),
    reset: methodNoInput('settings:reset'),
    onChanged: (listener: (payload: IpcEventPayload<'settings:changed'>) => void) =>
      subscribe('settings:changed', listener)
  },
  shell: {
    openExternal: method('shell:open-external'),
    openLocation: method('shell:open-location'),
    openProjectFolder: method('shell:open-project-folder')
  },
  storage: {
    changeDataDirectory: methodNoInput('storage:change-data-directory'),
    getUsage: methodNoInput('storage:get-usage')
  },
  system: {
    onThemeChanged: (listener: (payload: IpcEventPayload<'system:theme-changed'>) => void) =>
      subscribe('system:theme-changed', listener)
  },
  projects: {
    list: method('projects:list'),
    get: method('projects:get'),
    create: method('projects:create'),
    update: method('projects:update'),
    delete: method('projects:delete'),
    pickLogo: method('projects:pick-logo'),
    removeLogo: method('projects:remove-logo')
  },
  folders: {
    create: method('folders:create'),
    rename: method('folders:rename'),
    delete: method('folders:delete'),
    move: method('folders:move')
  },
  notes: {
    tree: method('notes:tree'),
    listDeleted: method('notes:list-deleted'),
    create: method('notes:create'),
    update: method('notes:update'),
    duplicate: method('notes:duplicate'),
    delete: method('notes:delete'),
    restore: method('notes:restore'),
    purge: method('notes:purge'),
    reorder: method('notes:reorder'),
    read: method('notes:read'),
    save: method('notes:save'),
    search: method('notes:search'),
    versions: method('notes:versions'),
    readVersion: method('notes:version-read'),
    restoreVersion: method('notes:version-restore'),
    onExternalChange: (listener: (payload: IpcEventPayload<'notes:external-change'>) => void) =>
      subscribe('notes:external-change', listener)
  },
  tasks: {
    list: method('tasks:list'),
    create: method('tasks:create'),
    update: method('tasks:update'),
    toggle: method('tasks:toggle'),
    delete: method('tasks:delete'),
    duplicate: method('tasks:duplicate'),
    reorder: method('tasks:reorder'),
    reschedule: method('tasks:reschedule'),
    carryOver: method('tasks:carry-over'),
    clearCompleted: method('tasks:clear-completed'),
    summary: method('tasks:summary'),
    days: method('tasks:days'),
    calendar: method('tasks:calendar'),
    timer: method('tasks:timer'),
    expireTimers: methodNoInput('tasks:expire-timers'),
    attachments: method('tasks:attachments'),
    addAttachment: method('tasks:attachment-add'),
    pickAttachments: method('tasks:attachment-pick'),
    removeAttachment: method('tasks:attachment-remove'),
    openAttachment: method('tasks:attachment-open')
  },
  tags: {
    list: methodNoInput('tags:list'),
    create: method('tags:create'),
    update: method('tags:update'),
    delete: method('tags:delete'),
    set: method('tags:set')
  },
  quickNotes: {
    list: methodNoInput('quick-notes:list'),
    create: method('quick-notes:create'),
    update: method('quick-notes:update'),
    delete: method('quick-notes:delete'),
    transferToNote: method('quick-notes:transfer-to-note'),
    openWindow: methodNoInput('quick-notes:open-window'),
    setWindowOnTop: method('quick-notes:set-window-on-top'),
    onChanged: (listener: (payload: IpcEventPayload<'quick-notes:changed'>) => void) =>
      subscribe('quick-notes:changed', listener)
  },
  search: {
    global: method('search:global')
  },
  mcp: {
    getState: methodNoInput('mcp:get-state'),
    copy: method('mcp:copy'),
    regenerateToken: methodNoInput('mcp:regenerate-token'),
    copyTunnel: method('mcp:copy-tunnel'),
    listTools: methodNoInput('mcp:list-tools'),
    testConnection: method('mcp:test-connection'),
    codexStatus: methodNoInput('mcp:codex-status'),
    configureCodex: methodNoInput('mcp:codex-configure'),
    onStateChanged: (listener: (payload: IpcEventPayload<'mcp:state-changed'>) => void) =>
      subscribe('mcp:state-changed', listener)
  },
  data: {
    onChanged: (listener: (payload: IpcEventPayload<'data:changed'>) => void) =>
      subscribe('data:changed', listener)
  },
  updates: {
    getState: methodNoInput('updates:get-state'),
    check: methodNoInput('updates:check'),
    download: methodNoInput('updates:download'),
    install: methodNoInput('updates:install'),
    onStateChanged: (listener: (payload: IpcEventPayload<'updates:state-changed'>) => void) =>
      subscribe('updates:state-changed', listener)
  },
  backup: {
    overview: methodNoInput('backup:overview'),
    create: methodNoInput('backup:create'),
    restore: method('backup:restore'),
    cancelRestore: methodNoInput('backup:cancel-restore'),
    chooseLocation: methodNoInput('backup:choose-location'),
    resetLocation: methodNoInput('backup:reset-location'),
    openFolder: methodNoInput('backup:open-folder')
  },
  templates: {
    list: method('templates:list'),
    save: method('templates:save'),
    delete: method('templates:delete'),
    apply: method('templates:apply')
  },
  vault: {
    status: methodNoInput('vault:status'),
    setup: method('vault:setup'),
    unlock: method('vault:unlock'),
    unlockWithPin: method('vault:unlock-pin'),
    lock: methodNoInput('vault:lock'),
    activity: methodNoInput('vault:activity'),
    changePassword: method('vault:change-password'),
    createRecoveryKey: methodNoInput('vault:recovery-create'),
    recover: method('vault:recover'),
    reset: method('vault:reset'),
    enablePin: method('vault:pin-enable'),
    disablePin: methodNoInput('vault:pin-disable'),
    list: methodNoInput('vault:list'),
    listIndex: methodNoInput('vault:list-index'),
    create: method('vault:create'),
    update: method('vault:update'),
    delete: method('vault:delete'),
    reveal: method('vault:reveal'),
    copy: method('vault:copy'),
    copyText: method('vault:copy-text'),
    exportBackup: methodNoInput('vault:export-backup'),
    pickBackup: methodNoInput('vault:pick-backup'),
    importBackup: method('vault:import-backup'),
    onStateChanged: (listener: (payload: IpcEventPayload<'vault:state-changed'>) => void) =>
      subscribe('vault:state-changed', listener)
  },
  bookmarks: {
    list: method('bookmarks:list'),
    checkDuplicate: method('bookmarks:check-duplicate'),
    create: method('bookmarks:create'),
    update: method('bookmarks:update'),
    refresh: method('bookmarks:refresh'),
    delete: method('bookmarks:delete'),
    reorder: method('bookmarks:reorder')
  },
  media: {
    listSources: method('media:list-sources'),
    addSource: method('media:add-source'),
    updateSource: method('media:update-source'),
    removeSource: method('media:remove-source'),
    scan: method('media:scan'),
    openFile: method('media:open-file'),
    revealFile: method('media:reveal-file'),
    openSource: method('media:open-source'),
    renameFiles: method('media:rename-files')
  },
  speech: {
    modelStatus: methodNoInput('speech:model-status'),
    transcribe: method('speech:transcribe'),
    onModelProgress: (listener: (payload: IpcEventPayload<'speech:model-progress'>) => void) =>
      subscribe('speech:model-progress', listener)
  },
  categories: {
    list: methodNoInput('categories:list'),
    create: method('categories:create'),
    update: method('categories:update'),
    delete: method('categories:delete')
  },
  assets: {
    save: method('assets:save'),
    resolve: method('assets:resolve'),
    pickVideo: method('assets:pick-video'),
    importVideo: method('assets:import-video'),
    /**
     * Path of a file dropped on the page (Electron no longer puts it on `File`). Only the
     * renderer's own drop events have one; '' for anything else.
     */
    pathForFile: (file: File): string => {
      try {
        return webUtils.getPathForFile(file)
      } catch {
        return ''
      }
    }
  },
  documents: {
    status: methodNoInput('documents:status'),
    import: method('documents:import'),
    export: method('documents:export')
  }
}

export type NotelyApi = typeof notelyApi

contextBridge.exposeInMainWorld('notely', notelyApi)
