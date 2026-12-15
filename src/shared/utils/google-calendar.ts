/**
 * "Add to Google Calendar" without any Google API: the event is described in a template link
 * that opens in the user's browser, where they review it and save it themselves. Notely never
 * signs in to Google and nothing is sent until the user clicks.
 */

const TEMPLATE_URL = 'https://calendar.google.com/calendar/render'
/** Google rejects very long template links; the details are cut well below that. */
const MAX_DETAILS = 1500
const MAX_TITLE = 300

export interface CalendarEventInput {
  title: string
  /** Day of the event, `YYYY-MM-DD`. */
  date: string
  details?: string | null
  /**
   * `HH:MM` start and end on `date` (24 h). Without them the event lasts all day. An end at or
   * before the start ends the next day (a night shift, 22:00 to 01:00).
   */
  startTime?: string | null
  endTime?: string | null
  /** IANA time zone the times are in (`America/Sao_Paulo`), so Google does not shift them. */
  timeZone?: string | null
}

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/

/** `09:30` → minutes since midnight, or null when it is not a valid 24 h time. */
export function timeToMinutes(time: string): number | null {
  const match = TIME.exec(time)
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}

/** Minutes since midnight (wrapping past 24 h) → `HH:MM`. */
export function minutesToTime(minutes: number): string {
  const value = ((minutes % 1440) + 1440) % 1440
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`
}

/** Event length in minutes from `start` to `end`; an end at or before the start is the next day. */
export function eventMinutes(start: string, end: string): number | null {
  const from = timeToMinutes(start)
  const to = timeToMinutes(end)
  if (from === null || to === null) return null
  return to > from ? to - from : to + 1440 - from
}

/** `2026-12-15` → `20261215`; the next day is computed in UTC so time zones never shift it. */
function compactDay(isoDay: string, addDays = 0): string {
  const [year, month, day] = isoDay.split('-').map(Number)
  const value = new Date(Date.UTC(year, month - 1, day + addDays))
  return value.toISOString().slice(0, 10).replaceAll('-', '')
}

function cut(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

/** `20261215` + `09:30` → `20261215T093000` (local time, read in `ctz`). */
function compactDateTime(compact: string, time: string): string {
  return `${compact}T${time.replace(':', '')}00`
}

/**
 * Builds the template link: all day on `date`, or from `startTime` to `endTime` when both are
 * given (the end moves to the next day when it is not after the start).
 */
export function googleCalendarUrl(input: CalendarEventInput): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error('Invalid event date')
  const timed = Boolean(input.startTime || input.endTime)
  let dates = `${compactDay(input.date)}/${compactDay(input.date, 1)}`
  if (timed) {
    const start = input.startTime ?? ''
    const end = input.endTime ?? ''
    const from = timeToMinutes(start)
    const to = timeToMinutes(end)
    if (from === null || to === null) throw new Error('Invalid event time')
    const endDay = compactDay(input.date, to > from ? 0 : 1)
    dates = `${compactDateTime(compactDay(input.date), start)}/${compactDateTime(endDay, end)}`
  }
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: cut(input.title.trim() || '—', MAX_TITLE),
    dates
  })
  if (timed && input.timeZone) params.set('ctz', input.timeZone)
  const details = input.details?.trim()
  if (details) params.set('details', cut(details, MAX_DETAILS))
  return `${TEMPLATE_URL}?${params.toString()}`
}
