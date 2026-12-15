import { useState } from 'react'
import { ExternalLinkIcon } from 'lucide-react'
import { toast } from 'sonner'
import type { Task } from '@shared/schemas/tasks'
import {
  eventMinutes,
  googleCalendarUrl,
  minutesToTime,
  timeToMinutes
} from '@shared/utils/google-calendar'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { DatePicker } from '@/components/shared/date-picker'
import { useT, type Translate } from '@/i18n'
import { todayIso } from '@/lib/format'
import { notely } from '@/lib/notely-api'
import { cn } from '@/lib/utils'
import { useUiStore } from '@/stores/ui-store'

/** Lengths offered next to the times; each sets the end from the start. */
const DURATIONS = [15, 30, 60, 120] as const
const DEFAULT_MINUTES = 60
/** Start of a timed event on another day than today. */
const DEFAULT_START = '09:00'

/** The next half hour from now (`10:07` → `10:30`), for an event today. */
function nextHalfHour(): string {
  const now = new Date()
  return minutesToTime(Math.ceil((now.getHours() * 60 + now.getMinutes() + 1) / 30) * 30)
}

function durationLabel(t: Translate, minutes: number): string {
  if (minutes < 60) return t('calendarEvent.minutes', { count: minutes })
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0
    ? t('calendarEvent.hours', { count: hours })
    : t('calendarEvent.hoursMinutes', { hours, minutes: rest })
}

/**
 * "Add to Google Calendar": the user picks the day and either a time range or the whole day,
 * then Google Calendar opens in the browser with the event filled in (no Google sign-in here).
 */
export function GoogleCalendarDialog(): React.JSX.Element {
  const task = useUiStore((state) => state.calendarTask)
  const setTask = useUiStore((state) => state.setCalendarTask)
  return (
    <Dialog open={task !== null} onOpenChange={(open) => !open && setTask(null)}>
      <DialogContent className="sm:max-w-md">
        {task && <EventForm key={task.id} task={task} onClose={() => setTask(null)} />}
      </DialogContent>
    </Dialog>
  )
}

function EventForm({ task, onClose }: { task: Task; onClose: () => void }): React.JSX.Element {
  const t = useT()
  const [date, setDate] = useState(task.scheduledDate)
  const [allDay, setAllDay] = useState(false)
  const [start, setStart] = useState(() =>
    task.scheduledDate === todayIso() ? nextHalfHour() : DEFAULT_START
  )
  const [end, setEnd] = useState(() =>
    minutesToTime((timeToMinutes(start) ?? 0) + (task.quickMinutes ?? DEFAULT_MINUTES))
  )

  const length = eventMinutes(start, end)
  const sameTime = start === end
  const nextDay = length !== null && (timeToMinutes(end) ?? 0) <= (timeToMinutes(start) ?? 0)
  const valid = allDay || (length !== null && !sameTime)

  /** Moving the start keeps the length, as calendars do. */
  const changeStart = (value: string) => {
    const from = timeToMinutes(value)
    if (from !== null && length !== null && !sameTime) setEnd(minutesToTime(from + length))
    setStart(value)
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!valid) return
    try {
      const url = googleCalendarUrl({
        title: task.title,
        date,
        details: task.description,
        ...(allDay
          ? {}
          : {
              startTime: start,
              endTime: end,
              timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
            })
      })
      void notely.shell.openExternal(url)
      onClose()
    } catch {
      toast.error(t('calendarEvent.invalid'))
    }
  }

  return (
    <form onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>{t('tasks.addToGoogleCalendar')}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <DialogDescription>{t('calendarEvent.description')}</DialogDescription>
        <p className="mt-3 truncate text-sm font-medium">{task.title}</p>
        <FieldGroup className="py-4">
          <Field>
            <FieldLabel htmlFor="calendar-date">{t('calendarEvent.date')}</FieldLabel>
            <DatePicker id="calendar-date" value={date} onChange={(iso) => iso && setDate(iso)} />
          </Field>
          <Field orientation="horizontal">
            <FieldLabel htmlFor="calendar-all-day" className="flex-1">
              {t('calendarEvent.allDay')}
            </FieldLabel>
            <Switch id="calendar-all-day" checked={allDay} onCheckedChange={setAllDay} />
          </Field>
          {!allDay && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel htmlFor="calendar-start">{t('calendarEvent.start')}</FieldLabel>
                  <Input
                    id="calendar-start"
                    type="time"
                    step={300}
                    required
                    value={start}
                    onChange={(event) => changeStart(event.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="calendar-end">{t('calendarEvent.end')}</FieldLabel>
                  <Input
                    id="calendar-end"
                    type="time"
                    step={300}
                    required
                    value={end}
                    aria-invalid={sameTime || undefined}
                    onChange={(event) => setEnd(event.target.value)}
                  />
                </Field>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {DURATIONS.map((minutes) => (
                  <Button
                    key={minutes}
                    type="button"
                    size="xs"
                    variant={length === minutes && !sameTime ? 'secondary' : 'outline'}
                    aria-pressed={length === minutes && !sameTime}
                    onClick={() => setEnd(minutesToTime((timeToMinutes(start) ?? 0) + minutes))}
                  >
                    {durationLabel(t, minutes)}
                  </Button>
                ))}
              </div>
              <p
                role="status"
                className={cn('text-xs', sameTime ? 'text-destructive' : 'text-muted-foreground')}
              >
                {sameTime
                  ? t('calendarEvent.sameTime')
                  : length !== null &&
                    t(nextDay ? 'calendarEvent.durationNextDay' : 'calendarEvent.duration', {
                      duration: durationLabel(t, length)
                    })}
              </p>
            </>
          )}
        </FieldGroup>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={!valid}>
          <ExternalLinkIcon />
          {t('calendarEvent.open')}
        </Button>
      </DialogFooter>
    </form>
  )
}
