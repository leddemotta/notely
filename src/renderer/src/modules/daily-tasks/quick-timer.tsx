import { useEffect, useState } from 'react'
import { PauseIcon, PlayIcon, TimerIcon } from 'lucide-react'
import type { Task } from '@shared/schemas/tasks'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { Translate } from '@/i18n'
import { formatTimer, timerRemaining } from '@/lib/quick-timer'
import { cn } from '@/lib/utils'

export interface QuickTimerProps {
  t: Translate
  task: Task
  onPause: () => void
  onResume: () => void
  /** Gives one minute back (time lost to a distraction). */
  onAddMinute: () => void
}

/** The red countdown of a quick task, with pause/resume and +1 minute. */
export function QuickTimer({
  t,
  task,
  onPause,
  onResume,
  onAddMinute
}: QuickTimerProps): React.JSX.Element {
  const running = task.timerEndsAt !== null
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!running) return
    const tick = () => setNow(Date.now())
    // Right away (the clock may be stale after a pause or +1 minute), then every second.
    const first = window.setTimeout(tick, 0)
    const timer = window.setInterval(tick, 1000)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(timer)
    }
  }, [running, task.timerEndsAt])

  const left = timerRemaining(task, now)
  const label = running
    ? t('tasks.timerLeft', { time: formatTimer(left) })
    : t('tasks.timerPaused', { time: formatTimer(left) })

  return (
    <>
      <span data-slot="quick-timer" className="flex items-center gap-0.5">
        <span
          role="timer"
          aria-label={label}
          title={label}
          className={cn(
            'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums',
            running
              ? 'bg-red-500/12 text-red-700 dark:text-red-400'
              : 'bg-muted text-muted-foreground'
          )}
        >
          <TimerIcon className={cn('size-3', running && 'animate-pulse')} />
          {formatTimer(left)}
        </span>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={running ? t('tasks.timerPause') : t('tasks.timerResume')}
                onClick={running ? onPause : onResume}
                className="text-muted-foreground hover:text-foreground"
              />
            }
          >
            {running ? <PauseIcon className="size-3.5" /> : <PlayIcon className="size-3.5" />}
          </TooltipTrigger>
          <TooltipContent>
            {running ? t('tasks.timerPause') : t('tasks.timerResume')}
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={t('tasks.timerAddMinute')}
                onClick={onAddMinute}
                className="text-muted-foreground hover:text-foreground w-auto px-1 text-[11px] font-semibold"
              />
            }
          >
            +1
          </TooltipTrigger>
          <TooltipContent>{t('tasks.timerAddMinuteHint')}</TooltipContent>
        </Tooltip>
      </span>
    </>
  )
}
