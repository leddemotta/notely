import { create } from 'zustand'
import {
  applySettingsPatch,
  DEFAULT_SETTINGS,
  type AppSettings,
  type SettingsPatch
} from '@shared/schemas/settings'
import { notely } from '@/lib/notely-api'

type Status = 'idle' | 'loading' | 'ready' | 'error'

interface SettingsState {
  settings: AppSettings
  status: Status
  error: string | null
  load: () => Promise<void>
  update: (patch: SettingsPatch) => Promise<void>
  reset: () => Promise<void>
}

/**
 * Mirror of `settings/settings.json`. The main process is the source of truth; updates are applied
 * optimistically and rolled back when the main process rejects them.
 */
export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  status: 'idle',
  error: null,

  load: async () => {
    set({ status: 'loading', error: null })
    try {
      const settings = await notely.settings.get()
      set({ settings, status: 'ready' })
    } catch (error) {
      set({ status: 'error', error: error instanceof Error ? error.message : String(error) })
    }
  },

  update: async (patch) => {
    const previous = get().settings
    set({ settings: applySettingsPatch(previous, patch) })
    try {
      const settings = await notely.settings.update(patch)
      set({ settings })
    } catch (error) {
      set({ settings: previous })
      throw error
    }
  },

  reset: async () => {
    const settings = await notely.settings.reset()
    set({ settings })
  }
}))

export const useSettings = () => useSettingsStore((state) => state.settings)
export const useAppearance = () => useSettingsStore((state) => state.settings.appearance)
