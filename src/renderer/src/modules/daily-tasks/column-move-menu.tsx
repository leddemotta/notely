import { useState, type ReactNode } from 'react'
import { EllipsisIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { DatePanel } from '@/components/shared/date-picker'
import type { Translate } from '@/i18n'
import { shiftDay, todayIso } from '@/lib/format'

/** ⋯ button in a board column header that opens the column's actions. */
export function ColumnMenu({
  t,
  column,
  open,
  onOpenChange,
  children
}: {
  t: Translate
  /** Column name, for the button's accessible name. */
  column: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
  children: ReactNode
}): React.JSX.Element {
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-xs"
            className="text-muted-foreground -my-1"
            aria-label={t('tasks.columnActions', { column })}
            title={t('tasks.columnActions', { column })}
          />
        }
      >
        <EllipsisIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Column ⋯ that moves every card the column shows to another day at once. The count is in the
 * menu title so it is clear what moves; with filters on only the shown cards do.
 */
export function ColumnMoveMenu({
  t,
  column,
  day,
  count,
  filtered,
  dayLabel,
  onMove,
  extra
}: {
  t: Translate
  /** Column name, for the button's accessible name. */
  column: string
  /** The day the board shows. */
  day: string
  count: number
  /** Filters hide some cards: say that only the shown ones move. */
  filtered: boolean
  dayLabel: (iso: string) => string
  onMove: (target: string) => void
  /** More items, below the move section. */
  extra?: ReactNode
}): React.JSX.Element {
  const today = todayIso()
  const [open, setOpen] = useState(false)
  const targets = [
    ...(day !== today ? [{ label: t('tasks.today'), day: today }] : []),
    { label: t('tasks.nextDay'), day: shiftDay(day, 1) },
    { label: t('tasks.nextWeek'), day: shiftDay(day, 7) }
  ].filter((target) => target.day >= today)

  return (
    <ColumnMenu t={t} column={column} open={open} onOpenChange={setOpen}>
      <DropdownMenuGroup>
        <DropdownMenuLabel>{t('tasks.moveColumnTitle', { count })}</DropdownMenuLabel>
        {targets.map((target) => (
          <DropdownMenuItem
            key={target.label}
            disabled={count === 0}
            onClick={() => onMove(target.day)}
          >
            <span className="flex-1">{target.label}</span>
            <span className="text-muted-foreground text-xs">{dayLabel(target.day)}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuSub>
        <DropdownMenuSubTrigger disabled={count === 0}>
          {t('tasks.pickDate')}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="w-auto overflow-hidden p-0">
          <DatePanel
            value=""
            min={today}
            label={t('tasks.pickDate')}
            onPick={(iso) => {
              setOpen(false)
              if (iso && iso !== day) onMove(iso)
            }}
          />
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      {filtered && (
        <p className="text-muted-foreground px-2 pt-0.5 pb-1.5 text-xs">
          {t('tasks.moveColumnFiltered')}
        </p>
      )}
      {extra && (
        <>
          <DropdownMenuSeparator />
          {extra}
        </>
      )}
    </ColumnMenu>
  )
}
