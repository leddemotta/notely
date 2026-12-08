/**
 * User-chosen date format (Settings › General › Date format). A pattern is made of tokens:
 *
 *   YYYY 2026 · YY 26 · MMMM December · MMM Dec · MM 12 · M 12 · DD 08 · D 8 ·
 *   dddd Tuesday · ddd Tue · [text] literal text
 *
 * `auto` follows the interface language (Intl). Pure: no DOM, no Node.
 */

export const AUTO_DATE_FORMAT = 'auto'

/** Patterns offered in Settings; any other valid pattern is shown as "Custom". */
export const DATE_FORMAT_PRESETS = [
  'DD/MM/YYYY',
  'MM/DD/YYYY',
  'YYYY-MM-DD',
  'DD.MM.YYYY',
  'DD-MM-YYYY',
  'D MMM YYYY',
  'MMM D, YYYY',
  'DD MMM YYYY',
  'ddd, DD/MM/YYYY',
  'D [de] MMMM [de] YYYY'
] as const

const TOKEN_RE = /\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd/g
const DATE_TOKEN_RE = /YYYY|YY|MMMM|MMM|MM|M|DD|D/

/** A pattern needs at least one date token (a day, month or year) to be useful. */
export function isValidDatePattern(pattern: string): boolean {
  const withoutLiterals = pattern.replace(/\[[^\]]*\]/g, '')
  return pattern.length > 0 && pattern.length <= 40 && DATE_TOKEN_RE.test(withoutLiterals)
}

const pad = (value: number, size = 2) => String(value).padStart(size, '0')

const name = (date: Date, locale: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale, options).format(date)

/** Formats a date with a token pattern in the given language. */
export function formatWithPattern(date: Date, pattern: string, locale: string): string {
  return pattern.replace(TOKEN_RE, (token, literal: string | undefined) => {
    if (literal !== undefined) return literal
    switch (token) {
      case 'YYYY':
        return String(date.getFullYear())
      case 'YY':
        return pad(date.getFullYear() % 100)
      case 'MMMM':
        return name(date, locale, { month: 'long' })
      case 'MMM':
        return name(date, locale, { month: 'short' })
      case 'MM':
        return pad(date.getMonth() + 1)
      case 'M':
        return String(date.getMonth() + 1)
      case 'DD':
        return pad(date.getDate())
      case 'D':
        return String(date.getDate())
      case 'dddd':
        return name(date, locale, { weekday: 'long' })
      case 'ddd':
        return name(date, locale, { weekday: 'short' })
      default:
        return token
    }
  })
}

/** Numeric pattern used to type dates when the format is `auto`. */
export function typingPattern(pattern: string, locale: string): string {
  if (pattern !== AUTO_DATE_FORMAT) return pattern
  return locale.startsWith('en') ? 'MM/DD/YYYY' : 'DD/MM/YYYY'
}

const normalize = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\./g, '').toLowerCase()

function monthFromName(word: string, locale: string): number | null {
  const wanted = normalize(word)
  if (wanted.length < 3) return null
  for (let month = 0; month < 12; month += 1) {
    const date = new Date(2000, month, 1)
    for (const style of ['long', 'short'] as const) {
      const label = normalize(name(date, locale, { month: style }))
      if (label.startsWith(wanted) || wanted.startsWith(label)) return month + 1
    }
  }
  return null
}

const toIso = (year: number, month: number, day: number): string | null => {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null
  }
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`
}

/**
 * Reads a typed date written in the user's format (or as YYYY-MM-DD) and returns `YYYY-MM-DD`,
 * or null when it is not a real date. Separators are free; month names may be typed in full or
 * abbreviated; weekday names and literal text are ignored.
 */
export function parseWithPattern(text: string, pattern: string, locale: string): string | null {
  const input = text.trim()
  if (!input) return null
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(input)
  if (iso) return toIso(Number(iso[1]), Number(iso[2]), Number(iso[3]))

  const fields = (
    typingPattern(pattern, locale)
      .replace(/\[[^\]]*\]/g, ' ')
      .match(TOKEN_RE) ?? []
  ).filter((token) => !token.startsWith('d'))
  const numbers = input.match(/\d+/g) ?? []
  const words = input.match(/\p{L}+/gu) ?? []
  const monthWord = words.map((word) => monthFromName(word, locale)).find((month) => month)

  let year: number | null = null
  let month: number | null = null
  let day: number | null = null
  let next = 0
  for (const field of fields) {
    if (field.startsWith('Y')) {
      const value = numbers[next++]
      if (value === undefined) return null
      year = value.length <= 2 ? 2000 + Number(value) : Number(value)
    } else if (field === 'MMMM' || field === 'MMM') {
      month = monthWord ?? (numbers[next] !== undefined ? Number(numbers[next++]) : null)
    } else if (field.startsWith('M')) {
      const value = numbers[next++]
      month = value === undefined ? null : Number(value)
    } else if (field.startsWith('D')) {
      const value = numbers[next++]
      day = value === undefined ? null : Number(value)
    }
  }
  // A pattern without a year (e.g. "DD/MM") means the current year.
  if (year === null) year = new Date().getFullYear()
  if (month === null || day === null) return null
  return toIso(year, month, day)
}
