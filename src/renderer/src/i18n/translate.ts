import type { Locale } from '@shared/schemas/settings'
import { en, type MessageKey } from './en'
import { ptBR } from './pt-BR'

const dictionaries: Record<Locale, Record<MessageKey, string>> = { en, 'pt-BR': ptBR }

export type TranslateVars = Record<string, string | number>
export type Translate = (key: MessageKey, vars?: TranslateVars) => string

/** Pure translation function (no React, no DOM) so it can be unit-tested in isolation. */
export function translate(locale: Locale, key: MessageKey, vars?: TranslateVars): string {
  const template = dictionaries[locale]?.[key] ?? en[key] ?? key
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match
  )
}
