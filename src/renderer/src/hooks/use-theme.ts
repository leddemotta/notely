import { useEffect } from 'react'
import { create } from 'zustand'
import type { ThemeMode } from '@shared/schemas/settings'
import { resolveTheme, type ResolvedTheme } from '@shared/utils/theme'
import {
  applyAppearance,
  applyResolvedTheme,
  onSystemThemeChange,
  systemPrefersDark
} from '@/lib/theme'
import { notely } from '@/lib/notely-api'
import { applyDocumentLanguage } from '@/i18n'
import { useSettingsStore } from '@/stores/settings-store'

interface SystemThemeState {
  prefersDark: boolean
  setPrefersDark: (value: boolean) => void
}

const useSystemThemeStore = create<SystemThemeState>((set) => ({
  prefersDark: systemPrefersDark(),
  setPrefersDark: (prefersDark) => set({ prefersDark })
}))

export function useThemeMode(): [ThemeMode, (mode: ThemeMode) => Promise<void>] {
  const mode = useSettingsStore((state) => state.settings.appearance.theme)
  const update = useSettingsStore((state) => state.update)
  return [mode, (next) => update({ appearance: { theme: next } })]
}

export function useResolvedTheme(): ResolvedTheme {
  const mode = useSettingsStore((state) => state.settings.appearance.theme)
  const prefersDark = useSystemThemeStore((state) => state.prefersDark)
  return resolveTheme(mode, prefersDark)
}

/**
 * Keeps the document in sync with the theme, appearance and language preferences.
 * Mount once at the application root.
 */
export function useApplyTheme(): void {
  const appearance = useSettingsStore((state) => state.settings.appearance)
  const language = useSettingsStore((state) => state.settings.general.language)
  const prefersDark = useSystemThemeStore((state) => state.prefersDark)
  const setPrefersDark = useSystemThemeStore((state) => state.setPrefersDark)

  useEffect(() => {
    const unsubscribeMedia = onSystemThemeChange(setPrefersDark)
    const unsubscribeIpc = notely.system.onThemeChanged(({ shouldUseDarkColors }) =>
      setPrefersDark(shouldUseDarkColors)
    )
    return () => {
      unsubscribeMedia()
      unsubscribeIpc()
    }
  }, [setPrefersDark])

  useEffect(() => {
    applyResolvedTheme(resolveTheme(appearance.theme, prefersDark))
  }, [appearance.theme, prefersDark])

  useEffect(() => {
    applyAppearance(appearance)
  }, [appearance])

  useEffect(() => {
    applyDocumentLanguage(language)
  }, [language])
}
