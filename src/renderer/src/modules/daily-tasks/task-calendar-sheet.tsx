import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDaysIcon } from 'lucide-react'
import { enUS, ptBR } from 'react-day-picker/locale'
import type { DayButton } from 'react-day-picker'
import type { TaskCalendarDay } from '@shared/schemas/tasks'
import { Calendar, CalendarDayButton } from '@/components/ui/calendar'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from '@/components/ui/sheet'
import { useLocale, useT } from '@/i18n'
import { formatDay, parseIsoDay, shiftDay, toIsoDay, todayIso } from '@/lib/format'
import { notely } from '@/lib/notely-api'
import { cn } from '@/lib/utils'
import { useDatePattern } from '@/hooks/use-date-format'

/** How many days the "Upcoming" and "Past days" lists show. */
const LIST_LIMIT = 30
/** How far the lists look ahead and back. */
const LIST_RANGE_DAYS = 366

export interface TaskCalendarSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The day the board shows. */
  day: string
  onPickDay: (day: string) => void
  /** Changes whenever tasks change, so the counts are reloaded. */
  refreshKey: unknown
}

/** First and last day of the six weeks a month grid can show (outside days included). */
function monthRange(month: Date): { from: string; to: string } {
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0)
  return { from: shiftDay(toIsoDay(first), -7), to: shiftDay(toIsoDay(last), 14) }
}

/**
 * Drawer with a month calendar that marks the days with tasks (a dot: open tasks, or all done),
 * and the lists of upcoming and past days. Picking a day opens it on the board.
 */
export function TaskCalendarSheet({
  open,
  onOpenChange,
  day,
  onPickDay,
  refreshKey
}: TaskCalendarSheetProps): React.JSX.Element {
  const t = useT()
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="gap-0 data-[side=right]:w-[22rem] data-[side=right]:sm:max-w-[22rem]"
      >
        <SheetHeader className="pb-2">
          <SheetTitle>{t('tasks.calendar')}</SheetTitle>
          <SheetDescription>{t('tasks.calendarDescription')}</SheetDescription>
        </SheetHeader>
        {/* Mounted on each opening, so it starts on the month of the day on the board. */}
        <CalendarBody
          day={day}
          refreshKey={refreshKey}
          onPick={(iso) => {
            onPickDay(iso)
            onOpenChange(false)
          }}
        />
      </SheetContent>
    </Sheet>
  )
}

function CalendarBody({
  day,
  refreshKey,
  onPick: pick
}: {
  day: string
  refreshKey: unknown
  onPick: (day: string) => void
}): React.JSX.Element {
  const t = useT()
  const locale = useLocale()
  const datePattern = useDatePattern()
  const [month, setMonth] = useState(() => parseIsoDay(day))
  const [counts, setCounts] = useState<Map<string, TaskCalendarDay>>(new Map())
  const [upcoming, setUpcoming] = useState<TaskCalendarDay[]>([])
  const [past, setPast] = useState<TaskCalendarDay[]>([])

  useEffect(() => {
    let current = true
    notely.tasks
      .calendar(monthRange(month))
      .then((days) => {
        if (current) setCounts(new Map(days.map((item) => [item.date, item])))
      })
      .catch(() => undefined) // keep the previous marks
    return () => {
      current = false
    }
  }, [month, refreshKey])

  useEffect(() => {
    let current = true
    const today = todayIso()
    Promise.all([
      notely.tasks.calendar({ from: shiftDay(today, 1), to: shiftDay(today, LIST_RANGE_DAYS) }),
      notely.tasks.calendar({ from: shiftDay(today, -LIST_RANGE_DAYS), to: shiftDay(today, -1) })
    ])
      .then(([next, before]) => {
        if (!current) return
        setUpcoming(next.slice(0, LIST_LIMIT))
        setPast(before.reverse().slice(0, LIST_LIMIT))
      })
      .catch(() => undefined) // keep the previous lists
    return () => {
      current = false
    }
  }, [refreshKey])

  const describe = useCallback(
    (item: TaskCalendarDay | undefined) =>
      !item
        ? t('tasks.calendarNoTasks')
        : item.open > 0
          ? t('tasks.calendarOpen', { open: item.open, done: item.completed })
          : t('tasks.calendarAllDone', { done: item.completed }),
    [t]
  )

  const dayButton = useMemo(
    () =>
      function TaskDayButton({
        children,
        ...props
      }: React.ComponentProps<typeof DayButton>): React.JSX.Element {
        const item = counts.get(toIsoDay(props.day.date))
        return (
          <CalendarDayButton {...props}>
            {children}
            <span
              aria-hidden="true"
              data-slot="calendar-day-dot"
              className={cn(
                'size-1.5 rounded-full !opacity-100',
                !item
                  ? 'bg-transparent'
                  : item.open > 0
                    ? 'bg-primary group-data-[selected=true]/day:bg-primary-foreground'
                    : 'group-data-[selected=true]/day:bg-primary-foreground bg-emerald-500'
              )}
            />
          </CalendarDayButton>
        )
      },
    [counts]
  )

  const dayList = (title: string, items: TaskCalendarDay[]) => (
    <section aria-label={title} className="flex flex-col gap-1">
      <h3 className="text-muted-foreground px-1 text-xs font-medium">{title}</h3>
      {items.length === 0 ? (
        <p className="text-muted-foreground px-1 py-1 text-xs">{t('tasks.noHistory')}</p>
      ) : (
        <ul className="flex flex-col">
          {items.map((item) => (
            <li key={item.date}>
              <button
                type="button"
                onClick={() => pick(item.date)}
                aria-current={item.date === day ? 'date' : undefined}
                className={cn(
                  'hover:bg-muted focus-visible:ring-ring/50 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none focus-visible:ring-2',
                  item.date === day && 'bg-muted font-medium'
                )}
              >
                <CalendarDaysIcon className="text-muted-foreground size-4 shrink-0" />
                <span className="flex-1 truncate">{formatDay(item.date, locale, datePattern)}</span>
                <span
                  className={cn(
                    'text-xs tabular-nums',
                    item.open > 0 ? 'text-primary dark:text-sky-300' : 'text-muted-foreground'
                  )}
                  title={describe(item)}
                >
                  {item.open > 0 ? item.open : `✓ ${item.completed}`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )

  return (
    <div className="scrollbar-primary flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-6">
      <Calendar
        mode="single"
        required
        selected={parseIsoDay(day)}
        onSelect={(date) => pick(toIsoDay(date))}
        month={month}
        onMonthChange={setMonth}
        locale={locale === 'pt-BR' ? ptBR : enUS}
        labels={{
          labelDayButton: (date, modifiers, options) => {
            const name = date.toLocaleDateString(options?.locale?.code, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric'
            })
            const today = modifiers.today ? `${t('tasks.today')}, ` : ''
            return `${today}${name}: ${describe(counts.get(toIsoDay(date)))}`
          }
        }}
        components={{ DayButton: dayButton }}
        className="w-full rounded-lg border p-2 [--cell-size:--spacing(10)]"
        classNames={{ root: 'w-full' }}
      />
      <div className="text-muted-foreground flex items-center gap-4 px-1 text-xs">
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="bg-primary size-1.5 rounded-full" />
          {t('tasks.calendarLegendOpen')}
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" />
          {t('tasks.calendarLegendDone')}
        </span>
      </div>
      {dayList(t('tasks.upcoming'), upcoming)}
      {dayList(t('tasks.pastDays'), past)}
    </div>
  )
}
