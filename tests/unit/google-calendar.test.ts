import { describe, expect, it } from 'vitest'
import { googleCalendarUrl } from '@shared/utils/google-calendar'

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

  it('rejects malformed dates', () => {
    expect(() => googleCalendarUrl({ title: 'x', date: '15/12/2026' })).toThrow()
  })
})
