import { describe, expect, it } from 'vitest'
import {
  eventMinutes,
  googleCalendarUrl,
  minutesToTime,
  timeToMinutes
} from '@shared/utils/google-calendar'

describe('googleCalendarUrl', () => {
  it('builds an all-day template link', () => {
    const url = new URL(googleCalendarUrl({ title: 'Ship the release', date: '2026-12-15' }))
    expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render')
    expect(url.searchParams.get('action')).toBe('TEMPLATE')
    expect(url.searchParams.get('text')).toBe('Ship the release')
    expect(url.searchParams.get('dates')).toBe('20261215/20261216')
    expect(url.searchParams.has('details')).toBe(false)
  })

  it('rolls over months and years for the end day', () => {
    const url = new URL(googleCalendarUrl({ title: 'x', date: '2026-12-31' }))
    expect(url.searchParams.get('dates')).toBe('20261231/20270101')
  })

  it('encodes details and cuts long text', () => {
    const url = new URL(
      googleCalendarUrl({ title: 'A & B', date: '2026-02-28', details: `ação ${'x'.repeat(3000)}` })
    )
    expect(url.searchParams.get('text')).toBe('A & B')
    expect(url.searchParams.get('dates')).toBe('20260228/20260301')
    const details = url.searchParams.get('details') ?? ''
    expect(details.startsWith('ação')).toBe(true)
    expect(details.length).toBe(1500)
  })

  it('builds a timed event in the given time zone', () => {
    const url = new URL(
      googleCalendarUrl({
        title: 'Review',
        date: '2026-12-15',
        startTime: '09:30',
        endTime: '11:00',
        timeZone: 'America/Sao_Paulo'
      })
    )
    expect(url.searchParams.get('dates')).toBe('20261215T093000/20261215T110000')
    expect(url.searchParams.get('ctz')).toBe('America/Sao_Paulo')
  })

  it('ends the next day when the end is not after the start', () => {
    const url = new URL(
      googleCalendarUrl({ title: 'x', date: '2026-12-31', startTime: '22:00', endTime: '01:00' })
    )
    expect(url.searchParams.get('dates')).toBe('20261231T220000/20270101T010000')
    expect(url.searchParams.has('ctz')).toBe(false)
  })

  it('keeps all-day events without a time zone', () => {
    const url = new URL(googleCalendarUrl({ title: 'x', date: '2026-12-15', timeZone: 'UTC' }))
    expect(url.searchParams.get('dates')).toBe('20261215/20261216')
    expect(url.searchParams.has('ctz')).toBe(false)
  })

  it('converts and measures times', () => {
    expect(timeToMinutes('09:05')).toBe(545)
    expect(timeToMinutes('24:00')).toBeNull()
    expect(timeToMinutes('9:05')).toBeNull()
    expect(minutesToTime(545)).toBe('09:05')
    expect(minutesToTime(1440 + 30)).toBe('00:30')
    expect(eventMinutes('09:00', '10:30')).toBe(90)
    expect(eventMinutes('22:00', '01:00')).toBe(180)
    expect(eventMinutes('10:00', '10:00')).toBe(1440)
  })

  it('rejects malformed times', () => {
    expect(() =>
      googleCalendarUrl({ title: 'x', date: '2026-12-15', startTime: '25:00', endTime: '26:00' })
    ).toThrow()
    expect(() =>
      googleCalendarUrl({ title: 'x', date: '2026-12-15', startTime: '09:00' })
    ).toThrow()
  })

  it('rejects malformed dates', () => {
    expect(() => googleCalendarUrl({ title: 'x', date: '15/12/2026' })).toThrow()
  })
})
