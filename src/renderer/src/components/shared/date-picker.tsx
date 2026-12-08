import { useState } from 'react'
import { CalendarIcon, CornerDownLeftIcon } from 'lucide-react'
import { enUS, ptBR } from 'react-day-picker/locale'
import { formatWithPattern } from '@shared/utils/date-format'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useDateFormat } from '@/hooks/use-date-format'
import { useT } from '@/i18n'
import { parseIsoDay, shiftDay, toIsoDay, todayIso } from '@/lib/format'
import { cn } from '@/lib/utils'

interface DatePanelProps {
  /** `YYYY-MM-DD`, or '' for no date. */
  value: string
  onPick: (iso: string) => void
  /** Earliest day that can be picked (`YYYY-MM-DD`). */
  min?: string
  /** Shows "No date", which picks ''. */
  clearable?: boolean
  /** Label of the typed field. */
  label?: string
}

/**
 * Month calendar with a field to type the date in the user's format (Settings › General › Date
 * format) and shortcuts for today and tomorrow. Used in the date picker popover and inline in
 * menus.
 */
export function DatePanel({
  value,
  onPick,
  min,
  clearable = false,
  label
}: DatePanelProps): React.JSX.Element {
  const t = useT()
  const format = useDateFormat()
  const selected = value ? parseIsoDay(value) : undefined
  const [month, setMonth] = useState<Date>(() => selected ?? parseIsoDay(min ?? todayIso()))
  const [text, setText] = useState(() =>
    selected ? formatWithPattern(selected, format.typing, format.locale) : ''
  )
  const [invalid, setInvalid] = useState(false)
  const today = todayIso()
  const tomorrow = shiftDay(today, 1)
  const allowed = (iso: string) => !min || iso >= min

  const typed = (next: string) => {
    setText(next)
    setInvalid(false)
    const iso = format.parse(next)
    if (iso) setMonth(parseIsoDay(iso))
  }

  const applyTyped = () => {
    const iso = format.parse(text)
    if (iso && allowed(iso)) onPick(iso)
    else setInvalid(true)
  }

  return (
    <div
      data-slot="date-panel"
      className="flex w-[17rem] flex-col"
      // Inside a menu, typing and arrow keys belong to the panel; Escape still closes the menu.
      onKeyDown={(event) => event.key !== 'Escape' && event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="flex items-center gap-1.5 border-b p-2">
        <Input
          value={text}
          onChange={(event) => typed(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              applyTyped()
            }
          }}
          placeholder={format.typing}
          aria-label={label ?? t('datePicker.typeDate')}
          aria-invalid={invalid || undefined}
          title={t('datePicker.typeHint', { format: format.typing })}
          className="h-8 text-sm"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground shrink-0"
          aria-label={t('datePicker.apply')}
          disabled={text.trim().length === 0}
          onClick={applyTyped}
        >
          <CornerDownLeftIcon />
        </Button>
      </div>
      {invalid && (
        <p role="alert" className="text-destructive px-3 pt-2 text-xs">
          {min && format.parse(text)
            ? t('datePicker.tooEarly', { date: format.date(min) })
            : t('datePicker.invalid', { format: format.typing })}
        </p>
      )}
      <Calendar
        mode="single"
        selected={selected}
        month={month}
        onMonthChange={setMonth}
        onSelect={(date) => date && onPick(toIsoDay(date))}
        disabled={min ? { before: parseIsoDay(min) } : undefined}
        locale={format.locale === 'pt-BR' ? ptBR : enUS}
        className="mx-auto bg-transparent"
      />
      <div className="flex flex-wrap items-center gap-1 border-t p-2">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          disabled={!allowed(today)}
          onClick={() => onPick(today)}
        >
          {t('tasks.today')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          disabled={!allowed(tomorrow)}
          onClick={() => onPick(tomorrow)}
        >
          {t('tasks.tomorrow')}
        </Button>
        <span className="flex-1" />
        {clearable && value && (
          <Button type="button" variant="ghost" size="xs" onClick={() => onPick('')}>
            {t('datePicker.clear')}
          </Button>
        )}
      </div>
    </div>
  )
}

interface DatePickerProps {
  /** `YYYY-MM-DD`, or '' for no date (with `clearable`). */
  value: string
  onChange: (iso: string) => void
  id?: string
  'aria-label'?: string
  placeholder?: string
  min?: string
  clearable?: boolean
  disabled?: boolean
  className?: string
}

/** Button showing the date in the user's format that opens the calendar panel in a popover. */
export function DatePicker({
  value,
  onChange,
  id,
  'aria-label': ariaLabel,
  placeholder,
  min,
  clearable,
  disabled,
  className
}: DatePickerProps): React.JSX.Element {
  const t = useT()
  const format = useDateFormat()
  const [open, setOpen] = useState(false)
  const shown = value ? format.date(value) : (placeholder ?? t('datePicker.placeholder'))

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            type="button"
            variant="outline"
            disabled={disabled}
            aria-label={ariaLabel ? `${ariaLabel}: ${shown}` : undefined}
            className={cn('w-full justify-start gap-2 px-3 font-normal', className)}
          />
        }
      >
        <CalendarIcon className="text-muted-foreground" />
        <span className={cn('truncate', !value && 'text-muted-foreground')}>{shown}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto gap-0 overflow-hidden p-0">
        {open && (
          <DatePanel
            value={value}
            min={min}
            clearable={clearable}
            onPick={(iso) => {
              onChange(iso)
              setOpen(false)
            }}
          />
        )}
      </PopoverContent>
    </Popover>
  )
}
