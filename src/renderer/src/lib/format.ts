import type { Locale } from '@shared/schemas/settings'
import { AUTO_DATE_FORMAT, formatWithPattern } from '@shared/utils/date-format'

export function todayIso(offsetDays = 0): string {
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  return toIsoDay(date)
}

export function toIsoDay(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseIsoDay(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function shiftDay(iso: string, delta: number): string {
  const date = parseIsoDay(iso)
  date.setDate(date.getDate() + delta)
  return toIsoDay(date)
}

const dayFormat = (locale: Locale) =>
  new Intl.DateTimeFormat(locale, { weekday: 'short', month: 'short', day: 'numeric' })

const longDayFormat = (locale: Locale) =>
  new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  })

const shortDateFormat = (locale: Locale) =>
  new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' })

/** Short day label with the weekday ("Thu, Dec 10"), in the user's date format when one is set. */
export function formatDay(iso: string, locale: Locale = 'en', pattern = AUTO_DATE_FORMAT): string {
  const date = parseIsoDay(iso)
  if (pattern === AUTO_DATE_FORMAT) return dayFormat(locale).format(date)
  const text = formatWithPattern(date, pattern, locale)
  return pattern.includes('ddd') ? text : `${formatWithPattern(date, 'ddd', locale)}, ${text}`
}

/** Day with its full weekday ("Thursday, December 10, 2026"), or the user's date format with the weekday when one is set. */
export function formatLongDay(
  iso: string,
  locale: Locale = 'en',
  pattern = AUTO_DATE_FORMAT
): string {
  const text =
    pattern === AUTO_DATE_FORMAT
      ? longDayFormat(locale).format(parseIsoDay(iso))
      : formatDay(iso, locale, pattern)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** A date ("Dec 10, 2026"), in the user's date format when one is set. */
export function formatShortDate(
  iso: string,
  locale: Locale = 'en',
  pattern = AUTO_DATE_FORMAT
): string {
  const date = parseIsoDay(iso)
  return pattern === AUTO_DATE_FORMAT
    ? shortDateFormat(locale).format(date)
    : formatWithPattern(date, pattern, locale)
}

/** Date and time of an event (backups, history), in the user's date format when one is set. */
export function formatDateTime(
  value: Date | number,
  locale: Locale = 'en',
  pattern = AUTO_DATE_FORMAT
): string {
  const date = typeof value === 'number' ? new Date(value) : value
  if (pattern === AUTO_DATE_FORMAT) {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
  }
  const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(date)
  return `${formatWithPattern(date, pattern, locale)} ${time}`
}

/** Relative time such as "5 min ago" / "há 5 min", using Intl.RelativeTimeFormat. */
export function formatRelativeDate(
  iso: string,
  locale: Locale = 'en',
  pattern = AUTO_DATE_FORMAT
): string {
  const diffMs = Date.now() - new Date(iso).getTime()
  const minutes = Math.round(diffMs / 60_000)
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'narrow' })
  if (minutes < 1) return rtf.format(0, 'second')
  if (minutes < 60) return rtf.format(-minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (hours < 24) return rtf.format(-hours, 'hour')
  const days = Math.round(hours / 24)
  if (days < 30) return rtf.format(-days, 'day')
  // Older than a month: the date itself, in the user's date format when one is set.
  return pattern === AUTO_DATE_FORMAT
    ? dayFormat(locale).format(new Date(iso))
    : formatShortDate(toIsoDay(new Date(iso)), locale, pattern)
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[unit]}`
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}
