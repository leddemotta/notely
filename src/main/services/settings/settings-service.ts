import { promises as fs } from 'node:fs'
import {
  applySettingsPatch,
  DEFAULT_SETTINGS,
  settingsSchema,
  type AppSettings,
  type SettingsPatch
} from '@shared/schemas/settings'
import { readJsonFile, writeJsonFileAtomic } from '@main/utils/atomic-file'

export type SettingsListener = (settings: AppSettings, previous: AppSettings) => void

/**
 * Owns `settings/settings.json`.
 * - Reads are validated with Zod and fall back to defaults for missing/invalid fields.
 * - A corrupted file is preserved as `settings.json.corrupt-<timestamp>` instead of being lost.
 * - Writes are atomic and serialized so concurrent updates cannot interleave.
 */
export class SettingsService {
  private settings: AppSettings = DEFAULT_SETTINGS
  private listeners = new Set<SettingsListener>()
  private writeQueue: Promise<void> = Promise.resolve()

  constructor(private readonly filePath: string) {}

  get current(): AppSettings {
    return this.settings
  }

  async load(): Promise<AppSettings> {
    let raw: unknown
    try {
      raw = await readJsonFile(this.filePath)
    } catch (error) {
      await this.quarantineCorruptFile()
      raw = undefined
      void error
    }
    if (raw === undefined) {
      this.settings = DEFAULT_SETTINGS
      await this.persist()
      return this.settings
    }
    const parsed = settingsSchema.safeParse(raw)
    if (parsed.success) {
      this.settings = upgradeExistingInstall(raw, parsed.data)
      if (this.settings !== parsed.data) await this.persist()
      return this.settings
    }
    // Keep whatever is valid, section by section, and discard the rest.
    const recovered = upgradeExistingInstall(raw, recoverSettings(raw))
    await this.quarantineCorruptFile()
    this.settings = recovered
    await this.persist()
    return this.settings
  }

  async update(patch: SettingsPatch): Promise<AppSettings> {
    const previous = this.settings
    this.settings = applySettingsPatch(previous, patch)
    await this.persist()
    this.notify(previous)
    return this.settings
  }

  async reset(): Promise<AppSettings> {
    const previous = this.settings
    // Window geometry is a device preference and survives a reset.
    this.settings = { ...DEFAULT_SETTINGS, window: previous.window }
    await this.persist()
    this.notify(previous)
    return this.settings
  }

  subscribe(listener: SettingsListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Resolves when every pending write has been flushed. */
  flush(): Promise<void> {
    return this.writeQueue
  }

  private notify(previous: AppSettings): void {
    for (const listener of this.listeners) listener(this.settings, previous)
  }

  private persist(): Promise<void> {
    const snapshot = this.settings
    this.writeQueue = this.writeQueue
      .catch(() => undefined)
      .then(() => writeJsonFileAtomic(this.filePath, snapshot))
    return this.writeQueue
  }

  private async quarantineCorruptFile(): Promise<void> {
    try {
      await fs.rename(this.filePath, `${this.filePath}.corrupt-${Date.now()}`)
    } catch {
      // Nothing to quarantine.
    }
  }
}

/**
 * A settings file written before the first-run tour existed belongs to an existing install: the
 * tour is marked as done so only new installs see it.
 */
function upgradeExistingInstall(raw: unknown, settings: AppSettings): AppSettings {
  const general =
    typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).general : undefined
  const hasTourFlag = typeof general === 'object' && general !== null && 'tourCompleted' in general
  if (hasTourFlag || settings.general.tourCompleted) return settings
  return { ...settings, general: { ...settings.general, tourCompleted: true } }
}

function recoverSettings(raw: unknown): AppSettings {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_SETTINGS
  const source = raw as Record<string, unknown>
  const recovered: Record<string, unknown> = {}
  for (const key of Object.keys(settingsSchema.shape) as Array<keyof AppSettings>) {
    const sectionSchema = settingsSchema.shape[key]
    const result = sectionSchema.safeParse(source[key])
    if (result.success) recovered[key] = result.data
  }
  return settingsSchema.parse(recovered)
}
