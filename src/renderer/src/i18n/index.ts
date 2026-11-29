import { useCallback } from 'react'
import type { Locale } from '@shared/schemas/settings'
import { useSettingsStore } from '@/stores/settings-store'
import type { MessageKey } from './en'
import { translate, type Translate, type TranslateVars } from './translate'

export type { MessageKey, Translate, TranslateVars }
export { translate }

export function useLocale(): Locale {
  return useSettingsStore((state) => state.settings.general.language)
}

/** Returns a translator bound to the current interface language. */
export function useT(): Translate {
  const locale = useLocale()
  return useCallback<Translate>((key, vars) => translate(locale, key, vars), [locale])
}

/** Keeps `<html lang>` in sync; call once at the app root. */
export function applyDocumentLanguage(locale: Locale): void {
  document.documentElement.lang = locale
}
