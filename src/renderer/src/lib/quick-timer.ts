import type { Task } from '@shared/schemas/tasks'

/** A quick task has a timer (running or paused) and is not done yet. */
export function isQuickTask(task: Pick<Task, 'quickMinutes' | 'status'>): boolean {
  return task.quickMinutes !== null && task.status !== 'completed'
}

/** Time left on a quick task's timer at `now`. */
export function timerRemaining(
  task: Pick<Task, 'timerEndsAt' | 'timerRemainingMs'>,
  now: number
): number {
  if (task.timerEndsAt !== null) return Math.max(0, task.timerEndsAt - now)
  return task.timerRemainingMs ?? 0
}

/** `mm:ss`, rounding up so the timer shows 00:00 only when the time is really over. */
export function formatTimer(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(seconds / 60)
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

/** Quick tasks first (in their current order), then the rest; used by every board column. */
export function pinQuickTasks<T extends Pick<Task, 'quickMinutes' | 'status'>>(list: T[]): T[] {
  const quick = list.filter(isQuickTask)
  if (quick.length === 0) return list
  return [...quick, ...list.filter((task) => !isQuickTask(task))]
}
