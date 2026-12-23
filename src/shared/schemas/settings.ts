import { z } from 'zod'
import { AUTO_DATE_FORMAT, isValidDatePattern } from '../utils/date-format'
import { EDITOR_ZOOM } from '../utils/editor-zoom'
import { TRANSCRIPTION_LANGUAGES } from './speech'

export const THEME_MODES = ['light', 'dark', 'system'] as const
export const themeModeSchema = z.enum(THEME_MODES)
export type ThemeMode = z.infer<typeof themeModeSchema>

export const FONT_SIZES = ['small', 'default', 'large'] as const
export const DENSITIES = ['comfortable', 'compact'] as const
/** Thumbnail size on the project Media tab; the grid fits as many columns as the size allows. */
export const MEDIA_TILE_SIZES = ['small', 'medium', 'large', 'xlarge'] as const
export type MediaTileSize = (typeof MEDIA_TILE_SIZES)[number]
/** Grid of previews or a table with one row per file. */
export const MEDIA_VIEWS = ['grid', 'list'] as const
export type MediaView = (typeof MEDIA_VIEWS)[number]
/** Favorite projects in the sidebar: a grid of tiles or rows with a summary line. */
export const FAVORITE_PROJECTS_VIEWS = ['grid', 'list'] as const
export type FavoriteProjectsView = (typeof FAVORITE_PROJECTS_VIEWS)[number]
export const EDITOR_MODES = ['visual', 'source', 'split'] as const
export type EditorMode = (typeof EDITOR_MODES)[number]
export const STARTUP_PAGES = ['tasks', 'projects', 'bookmarks'] as const
/** Order of the Daily Tasks list: the saved manual order, or a derived one (drag disabled). */
export const TASK_SORTS = ['manual', 'priority', 'title', 'newest'] as const
export type TaskSort = (typeof TASK_SORTS)[number]
/** Order of the notes sidebar: the saved manual order (drag to change it) or a derived one. */
export const NOTE_SORTS = ['manual', 'title-asc', 'title-desc', 'updated', 'created'] as const
export type NoteSort = (typeof NOTE_SORTS)[number]
export const LOCALES = ['en', 'pt-BR'] as const
export const localeSchema = z.enum(LOCALES)
export type Locale = z.infer<typeof localeSchema>
/**
 * Language of the voice transcription output: `app` follows the interface language, `auto` keeps
 * whatever language was spoken, or a fixed language.
 */
export const VOICE_LANGUAGES = ['app', ...TRANSCRIPTION_LANGUAGES] as const
export type VoiceLanguage = (typeof VOICE_LANGUAGES)[number]

export const generalSettingsSchema = z.object({
  language: localeSchema.default('en'),
  startWithWindows: z.boolean().default(false),
  /** Closing the window hides it to the tray (off the taskbar) instead of quitting. */
  minimizeToTray: z.boolean().default(true),
  startupPage: z.enum(STARTUP_PAGES).default('tasks'),
  taskSort: z.enum(TASK_SORTS).default('manual'),
  noteSort: z.enum(NOTE_SORTS).default('manual'),
  /** How dates are written: `auto` (by language) or a token pattern such as `DD/MM/YYYY`. */
  dateFormat: z
    .string()
    .refine((value) => value === AUTO_DATE_FORMAT || isValidDatePattern(value))
    .default(AUTO_DATE_FORMAT),
  /** Windows notification when a quick task's time runs out. */
  timerNotifications: z.boolean().default(true),
  /** Output language of voice notes, independent of the interface language. */
  voiceLanguage: z.enum(VOICE_LANGUAGES).default('app'),
  /**
   * The first-run tour was finished or skipped. A fresh install starts with false; settings files
   * written before the tour existed are upgraded to true by the settings service.
   */
  tourCompleted: z.boolean().default(false)
})

export const appearanceSettingsSchema = z.object({
  theme: themeModeSchema.default('system'),
  fontSize: z.enum(FONT_SIZES).default('default'),
  density: z.enum(DENSITIES).default('comfortable'),
  sidebarCollapsed: z.boolean().default(false),
  showFavoriteProjects: z.boolean().default(true),
  favoriteProjectsView: z.enum(FAVORITE_PROJECTS_VIEWS).default('list'),
  mediaTileSize: z.enum(MEDIA_TILE_SIZES).default('medium'),
  mediaView: z.enum(MEDIA_VIEWS).default('grid'),
  /** Width in pixels of the quick notes drawer on Daily Tasks. */
  quickNotesWidth: z.number().int().min(320).max(1600).default(440)
})

export const editorSettingsSchema = z.object({
  defaultMode: z.enum(EDITOR_MODES).default('visual'),
  fontFamily: z.string().min(1).max(120).default('Inter Variable'),
  fontSize: z.number().int().min(10).max(32).default(16),
  /** Zoom of the note editor in percent, on top of the font size (changed in the editor itself). */
  zoom: z.number().int().min(EDITOR_ZOOM.min).max(EDITOR_ZOOM.max).default(EDITOR_ZOOM.default),
  lineHeight: z.number().min(1).max(3).default(1.6),
  autosaveIntervalMs: z.number().int().min(500).max(60_000).default(1500),
  spellcheck: z.boolean().default(true),
  wordWrap: z.boolean().default(true),
  showLineNumbers: z.boolean().default(true)
})

export const securitySettingsSchema = z.object({
  autoLockTimeoutMinutes: z.number().int().min(1).max(240).default(10),
  clipboardTimeoutSeconds: z.number().int().min(5).max(300).default(30),
  lockOnWindowsLock: z.boolean().default(true),
  lockOnMinimize: z.boolean().default(false),
  lockOnSuspend: z.boolean().default(true)
})

export const backupSettingsSchema = z.object({
  automaticBackup: z.boolean().default(false),
  frequency: z.enum(['daily', 'weekly', 'monthly']).default('weekly'),
  retention: z.number().int().min(1).max(100).default(10),
  /** Custom backup location; null uses `<data root>/backups`. */
  location: z.string().nullable().default(null)
})

/** Update checks against the project's public GitHub Releases. */
export const updateSettingsSchema = z.object({
  autoCheck: z.boolean().default(true)
})

/**
 * AI agents (MCP): a local named pipe that MCP clients (Claude Code, Claude Desktop) reach through
 * the bundled bridge script. Off by default; the access token never lives in this file.
 */
export const mcpSettingsSchema = z.object({
  enabled: z.boolean().default(false)
})

/** Custom key bindings for global shortcuts: shortcut id → "Ctrl+Shift+K". Missing ids use defaults. */
export const shortcutSettingsSchema = z.object({
  bindings: z.record(z.string().max(60), z.string().min(1).max(40)).default({})
})

export const windowBoundsSchema = z.object({
  x: z.number().int().optional(),
  y: z.number().int().optional(),
  width: z.number().int().min(640),
  height: z.number().int().min(480),
  isMaximized: z.boolean().default(false)
})

/** Position and size of the floating quick note window (null: centred, default size). */
export const quickNoteWindowBoundsSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
  width: z.number().int().min(280),
  height: z.number().int().min(200)
})

export const windowSettingsSchema = z.object({
  bounds: windowBoundsSchema.default({ width: 1280, height: 800, isMaximized: false }),
  quickNoteBounds: quickNoteWindowBoundsSchema.nullable().default(null),
  /** The floating quick note window stays above other windows. */
  quickNoteOnTop: z.boolean().default(true)
})

export const settingsSchema = z.object({
  /** Schema version of the settings file, bumped when a migration is needed. */
  version: z.literal(1).default(1),
  general: generalSettingsSchema.default(generalSettingsSchema.parse({})),
  appearance: appearanceSettingsSchema.default(appearanceSettingsSchema.parse({})),
  editor: editorSettingsSchema.default(editorSettingsSchema.parse({})),
  security: securitySettingsSchema.default(securitySettingsSchema.parse({})),
  backup: backupSettingsSchema.default(backupSettingsSchema.parse({})),
  shortcuts: shortcutSettingsSchema.default(shortcutSettingsSchema.parse({})),
  updates: updateSettingsSchema.default(updateSettingsSchema.parse({})),
  mcp: mcpSettingsSchema.default(mcpSettingsSchema.parse({})),
  window: windowSettingsSchema.default(windowSettingsSchema.parse({}))
})

export type AppSettings = z.infer<typeof settingsSchema>

type PatchShape<S extends z.ZodRawShape> = {
  [K in keyof S]: z.ZodOptional<S[K] extends z.ZodDefault<infer Inner> ? Inner : S[K]>
}

/**
 * Like `.partial()`, but without the field defaults. Zod 4 applies a field's `.default()` even when
 * it is wrapped in `.optional()`, so `.partial()` would turn `{ sidebarCollapsed: true }` into a
 * patch that also resets every other field of the section (theme included) to its default.
 */
function patchOf<S extends z.ZodRawShape>(schema: z.ZodObject<S>): z.ZodObject<PatchShape<S>> {
  const shape: Record<string, z.ZodType> = {}
  for (const [key, field] of Object.entries(schema.shape)) {
    const inner = (field instanceof z.ZodDefault ? field.unwrap() : field) as z.ZodType
    shape[key] = inner.optional()
  }
  return z.object(shape) as unknown as z.ZodObject<PatchShape<S>>
}

/** A partial update: each section may be omitted, and each field inside a section may be omitted. */
export const settingsPatchSchema = z.object({
  general: patchOf(generalSettingsSchema).optional(),
  appearance: patchOf(appearanceSettingsSchema).optional(),
  editor: patchOf(editorSettingsSchema).optional(),
  security: patchOf(securitySettingsSchema).optional(),
  backup: patchOf(backupSettingsSchema).optional(),
  shortcuts: patchOf(shortcutSettingsSchema).optional(),
  updates: patchOf(updateSettingsSchema).optional(),
  mcp: patchOf(mcpSettingsSchema).optional(),
  window: patchOf(windowSettingsSchema).optional()
})

/**
 * What the renderer may change through `settings:update`. The backup location is excluded: it is
 * only set by the main process after the user picks a folder in a native dialog.
 */
export const rendererSettingsPatchSchema = settingsPatchSchema.extend({
  backup: patchOf(backupSettingsSchema.omit({ location: true })).optional()
})

/** Input shape (fields with defaults may be omitted). */
export type SettingsPatch = z.input<typeof settingsPatchSchema>

export const DEFAULT_SETTINGS: AppSettings = settingsSchema.parse({})

/** Deep-merges a patch into settings, section by section, and validates the result. */
export function applySettingsPatch(current: AppSettings, patch: SettingsPatch): AppSettings {
  const merged = {
    ...current,
    general: { ...current.general, ...patch.general },
    appearance: { ...current.appearance, ...patch.appearance },
    editor: { ...current.editor, ...patch.editor },
    security: { ...current.security, ...patch.security },
    backup: { ...current.backup, ...patch.backup },
    shortcuts: { ...current.shortcuts, ...patch.shortcuts },
    updates: { ...current.updates, ...patch.updates },
    mcp: { ...current.mcp, ...patch.mcp },
    window: { ...current.window, ...patch.window }
  }
  return settingsSchema.parse(merged)
}
