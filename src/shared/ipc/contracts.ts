import { z } from 'zod'
import { globalSearchInputSchema, globalSearchResultSchema } from '../schemas/search'
import { updateStateSchema } from '../schemas/updates'
import {
  codexConfigureResultSchema,
  codexStatusSchema,
  dataChangedEventSchema,
  mcpCopyKindSchema,
  mcpStateSchema,
  mcpTestResultSchema,
  mcpTestTargetSchema,
  mcpToolInfoSchema,
  mcpTunnelCopyInputSchema
} from '../schemas/mcp'
import { backupInfoSchema, backupOverviewSchema } from '../schemas/backup'
import {
  applyTemplateInputSchema,
  saveTemplateInputSchema,
  templateListInputSchema,
  templateSchema
} from '../schemas/templates'
import {
  clipboardResultSchema,
  createVaultEntryInputSchema,
  masterPasswordSchema,
  pinSchema,
  updateVaultEntryInputSchema,
  vaultEntrySummarySchema,
  vaultIndexSchema,
  vaultStateEventSchema,
  vaultAttemptResultSchema,
  vaultStatusSchema
} from '../schemas/vault'
import { rendererSettingsPatchSchema, settingsSchema } from '../schemas/settings'
import { DATA_DIRECTORIES } from '../constants/storage'
import {
  createTagInputSchema,
  setTagsInputSchema,
  tagSchema,
  tagIdsSchema,
  updateTagInputSchema
} from '../schemas/tags'
import {
  createProjectInputSchema,
  idSchema,
  projectListQuerySchema,
  projectSchema,
  updateProjectInputSchema
} from '../schemas/projects'
import {
  createFolderInputSchema,
  createNoteInputSchema,
  externalChangeEventSchema,
  folderSchema,
  noteContentSchema,
  noteSchema,
  noteSearchHitSchema,
  noteSearchInputSchema,
  noteTreeSchema,
  noteVersionContentSchema,
  noteVersionSchema,
  renameFolderInputSchema,
  moveFolderInputSchema,
  reorderNotesInputSchema,
  saveNoteInputSchema,
  saveNoteResultSchema,
  updateNoteInputSchema
} from '../schemas/notes'
import {
  bookmarkListQuerySchema,
  bookmarkSchema,
  bookmarkUrlSchema,
  categorySchema,
  createBookmarkInputSchema,
  createCategoryInputSchema,
  duplicateCheckSchema,
  metadataResultSchema,
  reorderBookmarksInputSchema,
  updateBookmarkInputSchema,
  updateCategoryInputSchema
} from '../schemas/bookmarks'
import {
  addTaskAttachmentInputSchema,
  taskAttachmentSchema,
  countResultSchema,
  createTaskInputSchema,
  isoDaySchema,
  reorderTasksInputSchema,
  rescheduleTasksInputSchema,
  taskListQuerySchema,
  taskSchema,
  duplicateTaskInputSchema,
  expiredTimersSchema,
  taskCalendarDaySchema,
  taskCalendarInputSchema,
  taskSummarySchema,
  taskTimerInputSchema,
  updateTaskInputSchema
} from '../schemas/tasks'
import {
  createQuickNoteInputSchema,
  quickNoteSchema,
  transferQuickNoteToNoteInputSchema,
  transferQuickNoteToNoteResultSchema,
  updateQuickNoteInputSchema
} from '../schemas/quick-notes'
import {
  addMediaSourceInputSchema,
  mediaFileRefSchema,
  mediaScanResultSchema,
  mediaSourceSchema,
  renameMediaFilesInputSchema,
  renameMediaFilesResultSchema,
  updateMediaSourceInputSchema
} from '../schemas/media'
import {
  speechModelProgressSchema,
  speechModelStatusSchema,
  transcribeAudioInputSchema,
  transcriptionResultSchema
} from '../schemas/speech'
import {
  conversionStatusSchema,
  exportDocumentInputSchema,
  exportDocumentResultSchema,
  importDocumentInputSchema,
  importDocumentResultSchema,
  importVideoInputSchema,
  noteVideoAssetSchema,
  pickVideoInputSchema,
  pickVideoResultSchema,
  resolveAssetInputSchema,
  saveAssetInputSchema,
  saveAssetResultSchema
} from '../schemas/documents'

/**
 * Typed IPC contracts shared by the main process, the preload script and the renderer.
 *
 * - `invoke` channels follow request/response semantics (renderer -> main -> renderer).
 * - `events` are pushed from main to the renderer.
 *
 * Every payload is validated with Zod on both sides of the bridge; the main process is the
 * authority and re-validates everything it receives.
 */

export const appInfoSchema = z.object({
  name: z.string(),
  version: z.string(),
  author: z.string(),
  isPackaged: z.boolean(),
  platform: z.string(),
  arch: z.string(),
  versions: z.object({
    electron: z.string(),
    chrome: z.string(),
    node: z.string(),
    sqlite: z.string()
  }),
  paths: z.object({
    dataRoot: z.string(),
    database: z.string(),
    settingsFile: z.string(),
    logs: z.string()
  }),
  database: z.object({
    appliedMigrations: z.number().int().nonnegative(),
    journalMode: z.string(),
    fts5: z.boolean()
  })
})
export type AppInfo = z.infer<typeof appInfoSchema>

export const storageUsageSchema = z.object({
  totalBytes: z.number().nonnegative(),
  directories: z.array(
    z.object({
      key: z.enum(Object.keys(DATA_DIRECTORIES) as [keyof typeof DATA_DIRECTORIES]),
      path: z.string(),
      bytes: z.number().nonnegative(),
      files: z.number().int().nonnegative()
    })
  )
})
export type StorageUsage = z.infer<typeof storageUsageSchema>

export const windowStateSchema = z.object({
  isMaximized: z.boolean(),
  isFullScreen: z.boolean(),
  isFocused: z.boolean()
})
export type WindowState = z.infer<typeof windowStateSchema>

export const windowEditActionSchema = z.enum(['cut', 'copy', 'paste', 'pasteAndMatchStyle'])
export type WindowEditAction = z.infer<typeof windowEditActionSchema>

/** Named locations that the renderer may ask the main process to open. No arbitrary paths. */
export const openableLocationSchema = z.enum(['dataRoot', 'logs', 'backups', 'templates'])
export type OpenableLocation = z.infer<typeof openableLocationSchema>

export const externalUrlSchema = z.string().min(1).max(2048)

const noInput = z.undefined()
const projectIdInput = z.object({ projectId: idSchema })
const idInput = z.object({ id: idSchema })

export const ipcContracts = {
  // Application
  'app:get-info': { input: noInput, output: appInfoSchema },
  'window:minimize': { input: noInput, output: z.void() },
  'window:toggle-maximize': { input: noInput, output: windowStateSchema },
  'window:close': { input: noInput, output: z.void() },
  'window:get-state': { input: noInput, output: windowStateSchema },
  'window:edit-action': { input: windowEditActionSchema, output: z.void() },
  'settings:get': { input: noInput, output: settingsSchema },
  'settings:update': { input: rendererSettingsPatchSchema, output: settingsSchema },
  'settings:reset': { input: noInput, output: settingsSchema },
  'shell:open-external': { input: externalUrlSchema, output: z.void() },
  'shell:open-location': { input: openableLocationSchema, output: z.void() },
  'shell:open-project-folder': { input: projectIdInput, output: z.void() },
  'storage:get-usage': { input: noInput, output: storageUsageSchema },

  // Projects
  'projects:list': { input: projectListQuerySchema, output: z.array(projectSchema) },
  'projects:get': { input: idInput, output: projectSchema.nullable() },
  'projects:create': { input: createProjectInputSchema, output: projectSchema },
  'projects:update': { input: updateProjectInputSchema, output: projectSchema },
  'projects:delete': { input: idInput, output: z.void() },
  /** Opens a file dialog, copies the chosen image into the project logo directory. */
  'projects:pick-logo': { input: idInput, output: projectSchema.nullable() },
  'projects:remove-logo': { input: idInput, output: projectSchema },

  // Folders and notes
  'notes:tree': { input: projectIdInput, output: noteTreeSchema },
  'notes:list-deleted': { input: projectIdInput, output: z.array(noteSchema) },
  'folders:create': { input: createFolderInputSchema, output: folderSchema },
  'folders:rename': { input: renameFolderInputSchema, output: folderSchema },
  'folders:delete': { input: idInput, output: z.void() },
  'folders:move': { input: moveFolderInputSchema, output: folderSchema },
  'notes:create': { input: createNoteInputSchema, output: noteSchema },
  'notes:update': { input: updateNoteInputSchema, output: noteSchema },
  'notes:duplicate': { input: idInput, output: noteSchema },
  'notes:delete': { input: idInput, output: z.void() },
  'notes:restore': { input: idInput, output: noteSchema },
  'notes:purge': { input: idInput, output: z.void() },
  'notes:reorder': { input: reorderNotesInputSchema, output: z.void() },
  'notes:read': { input: idInput, output: noteContentSchema },
  'notes:save': { input: saveNoteInputSchema, output: saveNoteResultSchema },
  'notes:search': { input: noteSearchInputSchema, output: z.array(noteSearchHitSchema) },
  'notes:versions': { input: idInput, output: z.array(noteVersionSchema) },
  'notes:version-read': { input: idInput, output: noteVersionContentSchema },
  'notes:version-restore': { input: idInput, output: saveNoteResultSchema },

  // Tasks
  'tasks:list': { input: taskListQuerySchema, output: z.array(taskSchema) },
  'tasks:create': { input: createTaskInputSchema, output: taskSchema },
  'tasks:update': { input: updateTaskInputSchema, output: taskSchema },
  'tasks:toggle': { input: idInput, output: taskSchema },
  'tasks:delete': { input: idInput, output: z.void() },
  'tasks:duplicate': { input: duplicateTaskInputSchema, output: taskSchema },
  'tasks:reorder': { input: reorderTasksInputSchema, output: z.void() },
  'tasks:reschedule': { input: rescheduleTasksInputSchema, output: countResultSchema },
  'tasks:carry-over': { input: z.object({ today: isoDaySchema }), output: countResultSchema },
  'tasks:clear-completed': { input: z.object({ date: isoDaySchema }), output: countResultSchema },
  'tasks:summary': { input: z.object({ today: isoDaySchema }), output: taskSummarySchema },
  'tasks:days': {
    input: z.object({ today: isoDaySchema }),
    output: z.object({ past: z.array(isoDaySchema), upcoming: z.array(isoDaySchema) })
  },
  'tasks:calendar': { input: taskCalendarInputSchema, output: z.array(taskCalendarDaySchema) },
  'tasks:timer': { input: taskTimerInputSchema, output: taskSchema },
  'tasks:expire-timers': { input: noInput, output: expiredTimersSchema },
  'tasks:attachments': {
    input: z.object({ taskId: idSchema }),
    output: z.array(taskAttachmentSchema)
  },
  'tasks:attachment-add': { input: addTaskAttachmentInputSchema, output: taskAttachmentSchema },
  /** Opens the native file dialog in main and copies the picked images. */
  'tasks:attachment-pick': {
    input: z.object({ taskId: idSchema }),
    output: z.array(taskAttachmentSchema)
  },
  'tasks:attachment-remove': { input: idInput, output: z.void() },
  'tasks:attachment-open': { input: idInput, output: z.void() },
  'tags:list': { input: noInput, output: z.array(tagSchema) },
  'tags:create': { input: createTagInputSchema, output: tagSchema },
  'tags:update': { input: updateTagInputSchema, output: tagSchema },
  'tags:delete': { input: idInput, output: z.void() },
  /** Replaces the tags of a task, project or bookmark; returns the stored ids. */
  'tags:set': { input: setTagsInputSchema, output: tagIdsSchema },

  // Quick notes (scratchpad inbox on the home page)
  'quick-notes:list': { input: noInput, output: z.array(quickNoteSchema) },
  'quick-notes:create': { input: createQuickNoteInputSchema, output: quickNoteSchema },
  'quick-notes:update': { input: updateQuickNoteInputSchema, output: quickNoteSchema },
  'quick-notes:delete': { input: idInput, output: z.void() },
  'quick-notes:transfer-to-note': {
    input: transferQuickNoteToNoteInputSchema,
    output: transferQuickNoteToNoteResultSchema
  },
  /** Opens (or focuses) the small floating window for writing a quick note beside other apps. */
  'quick-notes:open-window': { input: noInput, output: z.void() },
  /** Keeps the floating quick note window above other windows (saved in the settings). */
  'quick-notes:set-window-on-top': { input: z.boolean(), output: z.boolean() },

  // Bookmarks
  'bookmarks:list': { input: bookmarkListQuerySchema, output: z.array(bookmarkSchema) },
  'bookmarks:check-duplicate': {
    input: z.object({ url: bookmarkUrlSchema }),
    output: duplicateCheckSchema
  },
  'bookmarks:create': {
    input: createBookmarkInputSchema,
    output: z.object({ bookmark: bookmarkSchema, metadata: metadataResultSchema })
  },
  'bookmarks:update': { input: updateBookmarkInputSchema, output: bookmarkSchema },
  'bookmarks:refresh': {
    input: idInput,
    output: z.object({ bookmark: bookmarkSchema, metadata: metadataResultSchema })
  },
  'bookmarks:delete': { input: idInput, output: z.void() },
  'bookmarks:reorder': { input: reorderBookmarksInputSchema, output: z.void() },
  'categories:list': { input: noInput, output: z.array(categorySchema) },
  'categories:create': { input: createCategoryInputSchema, output: categorySchema },
  'categories:update': { input: updateCategoryInputSchema, output: categorySchema },
  'categories:delete': { input: idInput, output: z.void() },

  // Project media (folders and files anywhere on disk; paths are referenced, never copied)
  'media:list-sources': { input: projectIdInput, output: z.array(mediaSourceSchema) },
  /** Opens a folder/file dialog; returns the newly linked sources or null when cancelled. */
  'media:add-source': {
    input: addMediaSourceInputSchema,
    output: z.array(mediaSourceSchema).nullable()
  },
  'media:update-source': { input: updateMediaSourceInputSchema, output: mediaSourceSchema },
  'media:remove-source': { input: idInput, output: z.void() },
  'media:scan': { input: projectIdInput, output: mediaScanResultSchema },
  'media:open-file': { input: mediaFileRefSchema, output: z.void() },
  'media:reveal-file': { input: mediaFileRefSchema, output: z.void() },
  'media:open-source': { input: idInput, output: z.void() },
  /** Renames files on disk (same folder, new file name); each path is re-validated in main. */
  'media:rename-files': {
    input: renameMediaFilesInputSchema,
    output: renameMediaFilesResultSchema
  },

  // Offline speech-to-text (local Whisper model in the main process)
  'speech:model-status': { input: noInput, output: speechModelStatusSchema },
  'speech:transcribe': { input: transcribeAudioInputSchema, output: transcriptionResultSchema },

  // Backup, data directory, templates
  'backup:overview': { input: noInput, output: backupOverviewSchema },
  'backup:create': { input: noInput, output: backupInfoSchema },
  'backup:restore': {
    input: z.object({ name: z.string().min(1).max(200).optional() }),
    output: z.object({ createdAt: z.number(), appVersion: z.string() }).nullable()
  },
  'backup:cancel-restore': { input: noInput, output: z.void() },
  'backup:choose-location': {
    input: noInput,
    output: z.object({ location: z.string() }).nullable()
  },
  'backup:reset-location': { input: noInput, output: z.void() },
  'backup:open-folder': { input: noInput, output: z.void() },
  'storage:change-data-directory': {
    input: noInput,
    output: z.object({ root: z.string() }).nullable()
  },
  'app:relaunch': { input: noInput, output: z.void() },
  'templates:list': { input: templateListInputSchema, output: z.array(templateSchema) },
  'templates:save': { input: saveTemplateInputSchema, output: templateSchema },
  'templates:delete': { input: z.object({ id: z.string().min(1).max(300) }), output: z.void() },
  'templates:apply': { input: applyTemplateInputSchema, output: noteSchema },

  // Application updates (GitHub Releases, main process only)
  'updates:get-state': { input: noInput, output: updateStateSchema },
  'updates:check': { input: noInput, output: updateStateSchema },
  'updates:download': { input: noInput, output: updateStateSchema },
  'updates:install': { input: noInput, output: z.void() },

  // AI agents (local MCP pipe; the token never leaves the main process)
  'mcp:get-state': { input: noInput, output: mcpStateSchema },
  'mcp:copy': { input: mcpCopyKindSchema, output: z.void() },
  'mcp:regenerate-token': { input: noInput, output: mcpStateSchema },
  'mcp:copy-tunnel': { input: mcpTunnelCopyInputSchema, output: z.void() },
  'mcp:list-tools': { input: noInput, output: z.array(mcpToolInfoSchema) },
  'mcp:test-connection': { input: mcpTestTargetSchema, output: mcpTestResultSchema },
  // OpenAI Codex / ChatGPT desktop: Notely's entry in %USERPROFILE%\.codex\config.toml
  'mcp:codex-status': { input: noInput, output: codexStatusSchema },
  'mcp:codex-configure': { input: noInput, output: codexConfigureResultSchema },

  // Global search (the vault is never searched)
  'search:global': { input: globalSearchInputSchema, output: globalSearchResultSchema },

  // Vault (all cryptography happens in the main process)
  'vault:status': { input: noInput, output: vaultStatusSchema },
  'vault:setup': { input: z.object({ password: masterPasswordSchema }), output: vaultStatusSchema },
  'vault:unlock': {
    input: z.object({ password: z.string().min(1).max(1024) }),
    output: vaultAttemptResultSchema
  },
  'vault:unlock-pin': {
    input: z.object({ pin: z.string().min(1).max(32) }),
    output: vaultAttemptResultSchema
  },
  'vault:lock': { input: noInput, output: vaultStatusSchema },
  'vault:activity': { input: noInput, output: z.void() },
  'vault:change-password': {
    input: z.object({ current: z.string().min(1).max(1024), next: masterPasswordSchema }),
    output: vaultAttemptResultSchema
  },
  'vault:recovery-create': { input: noInput, output: z.object({ recoveryKey: z.string() }) },
  'vault:recover': {
    input: z.object({ recoveryKey: z.string().min(1).max(200), newPassword: masterPasswordSchema }),
    output: vaultAttemptResultSchema
  },
  'vault:reset': {
    input: z.object({ confirm: z.literal(true) }),
    output: z.object({ status: vaultStatusSchema, backupFile: z.string() })
  },
  'vault:pin-enable': { input: z.object({ pin: pinSchema }), output: vaultStatusSchema },
  'vault:pin-disable': { input: noInput, output: vaultStatusSchema },
  'vault:list': { input: noInput, output: z.array(vaultEntrySummarySchema) },
  /** Names and categories only, readable while locked (device-bound encryption). */
  'vault:list-index': { input: noInput, output: vaultIndexSchema },
  'vault:create': { input: createVaultEntryInputSchema, output: vaultEntrySummarySchema },
  'vault:update': { input: updateVaultEntryInputSchema, output: vaultEntrySummarySchema },
  'vault:delete': { input: idInput, output: z.void() },
  'vault:reveal': { input: idInput, output: z.object({ value: z.string() }) },
  'vault:copy': { input: idInput, output: clipboardResultSchema },
  'vault:copy-text': {
    input: z.object({ text: z.string().min(1).max(20_000) }),
    output: clipboardResultSchema
  },
  'vault:export-backup': { input: noInput, output: z.object({ path: z.string() }).nullable() },
  'vault:pick-backup': { input: noInput, output: z.object({ name: z.string() }).nullable() },
  'vault:import-backup': {
    input: z.object({ password: z.string().min(1).max(1024) }),
    output: z.object({
      imported: z.number().int().nonnegative(),
      error: z.enum(['INVALID_PASSWORD', 'THROTTLED']).nullable()
    })
  },

  // Assets and documents
  'assets:save': { input: saveAssetInputSchema, output: saveAssetResultSchema },
  'assets:resolve': { input: resolveAssetInputSchema, output: z.string() },
  'assets:pick-video': { input: pickVideoInputSchema, output: pickVideoResultSchema },
  'assets:import-video': { input: importVideoInputSchema, output: noteVideoAssetSchema },
  'documents:status': { input: noInput, output: conversionStatusSchema },
  'documents:import': { input: importDocumentInputSchema, output: importDocumentResultSchema },
  'documents:export': { input: exportDocumentInputSchema, output: exportDocumentResultSchema }
} as const

export type IpcContracts = typeof ipcContracts
export type IpcChannel = keyof IpcContracts
export type IpcInput<C extends IpcChannel> = z.input<IpcContracts[C]['input']>
export type IpcOutput<C extends IpcChannel> = z.output<IpcContracts[C]['output']>

export const IPC_CHANNELS = Object.keys(ipcContracts) as IpcChannel[]

export const ipcEvents = {
  'window:state-changed': windowStateSchema,
  'system:theme-changed': z.object({ shouldUseDarkColors: z.boolean() }),
  'notes:external-change': externalChangeEventSchema,
  'vault:state-changed': vaultStateEventSchema,
  'updates:state-changed': updateStateSchema,
  'speech:model-progress': speechModelProgressSchema,
  'app:command': z.object({ command: z.enum(['new-task', 'open-settings']) }),
  /** Quick notes were changed from another window: reload the list. */
  'quick-notes:changed': z.object({}),
  /** Settings changed in another window (sent to the floating quick note window). */
  'settings:changed': settingsSchema,
  'mcp:state-changed': mcpStateSchema,
  /** An AI agent (MCP) changed data: reload the matching lists. */
  'data:changed': dataChangedEventSchema
} as const

export type IpcEvents = typeof ipcEvents
export type IpcEventChannel = keyof IpcEvents
export type IpcEventPayload<E extends IpcEventChannel> = z.output<IpcEvents[E]>

export const IPC_EVENT_CHANNELS = Object.keys(ipcEvents) as IpcEventChannel[]
