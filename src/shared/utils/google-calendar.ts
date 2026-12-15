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
  /** Day of the event, `YYYY-MM-DD` (all-day event). */
  date: string
  details?: string | null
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

/** Builds the template link for an all-day event on `date`. */
export function googleCalendarUrl(input: CalendarEventInput): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error('Invalid event date')
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: cut(input.title.trim() || '—', MAX_TITLE),
    dates: `${compactDay(input.date)}/${compactDay(input.date, 1)}`
  })
  const details = input.details?.trim()
  if (details) params.set('details', cut(details, MAX_DETAILS))
  return `${TEMPLATE_URL}?${params.toString()}`
}
