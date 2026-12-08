import { useMemo } from 'react'
import { parseWithPattern, typingPattern } from '@shared/utils/date-format'
import { useLocale } from '@/i18n'
import { formatDateTime, formatDay, formatShortDate } from '@/lib/format'
import { useSettingsStore } from '@/stores/settings-store'

/** Date formatters bound to the interface language and the date format chosen in Settings. */
export function useDateFormat() {
  const locale = useLocale()
  const pattern = useSettingsStore((state) => state.settings.general.dateFormat)
  return useMemo(
    () => ({
      locale,
      pattern,
      /** "10/12/2026" or, with the automatic format, "Dec 10, 2026". */
      date: (iso: string) => formatShortDate(iso, locale, pattern),
      /** The date with its weekday. */
      day: (iso: string) => formatDay(iso, locale, pattern),
      dateTime: (value: Date | number) => formatDateTime(value, locale, pattern),
      /** Reads a typed date; null when it is not a real date. */
      parse: (text: string) => parseWithPattern(text, pattern, locale),
      /** Pattern to type dates in (numeric when the format is automatic). */
      typing: typingPattern(pattern, locale)
    }),
    [locale, pattern]
  )
}

/** The date format chosen in Settings (`auto` or a token pattern). */
export function useDatePattern(): string {
  return useSettingsStore((state) => state.settings.general.dateFormat)
}
