import { describe, expect, it } from 'vitest'
import {
  DATE_FORMAT_PRESETS,
  formatWithPattern,
  isValidDatePattern,
  parseWithPattern,
  typingPattern
} from '@shared/utils/date-format'
import {
  formatDateTime,
  formatDay,
  formatLongDay,
  formatRelativeDate,
  formatShortDate
} from '@/lib/format'
import { settingsSchema } from '@shared/schemas/settings'

const date = new Date(2026, 11, 8) // Tuesday, 8 December 2026

describe('formatWithPattern', () => {
  it('writes numeric patterns', () => {
    expect(formatWithPattern(date, 'DD/MM/YYYY', 'pt-BR')).toBe('08/12/2026')
    expect(formatWithPattern(date, 'MM/DD/YYYY', 'en')).toBe('12/08/2026')
    expect(formatWithPattern(date, 'YYYY-MM-DD', 'en')).toBe('2026-12-08')
    expect(formatWithPattern(date, 'D.M.YY', 'en')).toBe('8.12.26')
  })

  it('writes month and weekday names in the interface language', () => {
    expect(formatWithPattern(date, 'MMM D, YYYY', 'en')).toBe('Dec 8, 2026')
    expect(formatWithPattern(date, 'dddd', 'en')).toBe('Tuesday')
    expect(formatWithPattern(date, 'D [de] MMMM [de] YYYY', 'pt-BR')).toBe('8 de dezembro de 2026')
  })

  it('keeps bracketed text as it is', () => {
    expect(formatWithPattern(date, '[Day] DD [of] MM', 'en')).toBe('Day 08 of 12')
  })
})

describe('isValidDatePattern', () => {
  it('needs a day, month or year token', () => {
    for (const preset of DATE_FORMAT_PRESETS) expect(isValidDatePattern(preset)).toBe(true)
    expect(isValidDatePattern('')).toBe(false)
    expect(isValidDatePattern('dddd')).toBe(false)
    expect(isValidDatePattern('[YYYY]')).toBe(false)
    expect(isValidDatePattern('x'.repeat(41))).toBe(false)
  })

  it('is enforced by the settings schema', () => {
    expect(settingsSchema.parse({}).general.dateFormat).toBe('auto')
    expect(settingsSchema.parse({ general: { dateFormat: 'DD/MM/YYYY' } }).general.dateFormat).toBe(
      'DD/MM/YYYY'
    )
    expect(settingsSchema.safeParse({ general: { dateFormat: 'nothing' } }).success).toBe(false)
  })
})

describe('parseWithPattern', () => {
  it('reads dates typed in the chosen format with any separator', () => {
    expect(parseWithPattern('08/12/2026', 'DD/MM/YYYY', 'pt-BR')).toBe('2026-12-08')
    expect(parseWithPattern('8-12-26', 'DD/MM/YYYY', 'pt-BR')).toBe('2026-12-08')
    expect(parseWithPattern('12/08/2026', 'MM/DD/YYYY', 'en')).toBe('2026-12-08')
    expect(parseWithPattern('2026-12-08', 'DD.MM.YYYY', 'en')).toBe('2026-12-08')
  })

  it('reads month names and ignores weekdays and literal words', () => {
    expect(parseWithPattern('Dec 8, 2026', 'MMM D, YYYY', 'en')).toBe('2026-12-08')
    expect(parseWithPattern('8 de dezembro de 2026', 'D [de] MMMM [de] YYYY', 'pt-BR')).toBe(
      '2026-12-08'
    )
    expect(parseWithPattern('ter., 08/12/2026', 'ddd, DD/MM/YYYY', 'pt-BR')).toBe('2026-12-08')
  })

  it('uses the language order when the format is automatic', () => {
    expect(typingPattern('auto', 'en')).toBe('MM/DD/YYYY')
    expect(typingPattern('auto', 'pt-BR')).toBe('DD/MM/YYYY')
    expect(parseWithPattern('08/12/2026', 'auto', 'pt-BR')).toBe('2026-12-08')
    expect(parseWithPattern('12/08/2026', 'auto', 'en')).toBe('2026-12-08')
  })

  it('rejects dates that do not exist', () => {
    expect(parseWithPattern('31/02/2026', 'DD/MM/YYYY', 'pt-BR')).toBeNull()
    expect(parseWithPattern('hello', 'DD/MM/YYYY', 'pt-BR')).toBeNull()
    expect(parseWithPattern('', 'DD/MM/YYYY', 'pt-BR')).toBeNull()
  })
})

describe('app date formatters', () => {
  it('follow the chosen pattern and fall back to the language format', () => {
    expect(formatShortDate('2026-12-08', 'en')).toBe('Dec 8, 2026')
    expect(formatShortDate('2026-12-08', 'pt-BR', 'DD/MM/YYYY')).toBe('08/12/2026')
    expect(formatDay('2026-12-08', 'en', 'DD/MM/YYYY')).toBe('Tue, 08/12/2026')
    expect(formatDay('2026-12-08', 'en', 'ddd DD/MM')).toBe('Tue 08/12')
    expect(formatDateTime(new Date(2026, 11, 8, 14, 5), 'pt-BR', 'DD/MM/YYYY')).toBe(
      '08/12/2026 14:05'
    )
  })

  it('use the chosen pattern for long days and old relative dates', () => {
    expect(formatLongDay('2026-12-08', 'en')).toBe('Tuesday, December 8, 2026')
    expect(formatLongDay('2026-12-08', 'pt-BR', 'DD/MM/YYYY')).toMatch(/^Ter.*, 08\/12\/2026$/)
    const old = new Date(2025, 0, 15, 12).toISOString()
    expect(formatRelativeDate(old, 'pt-BR', 'DD/MM/YYYY')).toBe('15/01/2025')
  })
})
