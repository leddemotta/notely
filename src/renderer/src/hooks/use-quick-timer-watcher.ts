import { useEffect } from 'react'
import { toast } from 'sonner'
import { useT } from '@/i18n'
import { useTasksStore } from '@/stores/tasks-store'

/** setTimeout cannot wait longer than this. */
const MAX_DELAY_MS = 2_147_000_000
/** Check a little after the end so the main process sees the timer as finished. */
const GRACE_MS = 250

/**
 * Watches the quick task timers from anywhere in the app: when the soonest one ends, expired
 * quick tasks go back to "To do" with low priority (in the main process) and a toast says so.
 */
export function useQuickTimerWatcher(): void {
  const t = useT()
  const nextTimerAt = useTasksStore((state) => state.nextTimerAt)
  const expiredCount = useTasksStore((state) => state.expiredTimers.length)

  useEffect(() => {
    void useTasksStore.getState().checkTimers()
  }, [])

  useEffect(() => {
    if (nextTimerAt === null) return
    const delay = Math.min(Math.max(0, nextTimerAt - Date.now()) + GRACE_MS, MAX_DELAY_MS)
    const timer = window.setTimeout(() => void useTasksStore.getState().checkTimers(), delay)
    return () => window.clearTimeout(timer)
  }, [nextTimerAt])

  useEffect(() => {
    if (expiredCount === 0) return
    for (const task of useTasksStore.getState().takeExpiredTimers()) {
      toast.warning(t('tasks.timerExpired', { title: task.title }), {
        description: t('tasks.timerExpiredHint'),
        duration: 10_000
      })
    }
  }, [expiredCount, t])
}
