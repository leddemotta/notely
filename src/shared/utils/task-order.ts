import type { TaskMood, TaskPriority, TaskStatus } from '../schemas/tasks'

/**
 * Where a task sits in a board column. From the top:
 *
 * 1. excited (🤩): above everything, quick tasks included;
 * 2. regular tasks: quick tasks (with a timer) first, then high, medium, low, no priority;
 * 3. boring (😒);
 * 4. blocked (🫤, waiting on someone or something else): always last.
 *
 * Inside each mood group the usual order applies (quick first, then priority). Done tasks are
 * not grouped: their mood and timer no longer matter.
 */
export const MOOD_TIER: Record<TaskMood, number> = {
  excited: 3,
  boring: 1,
  blocked: 0
}
const NO_MOOD_TIER = 2

const PRIORITY_RANK: Record<TaskPriority, number> = { high: 3, medium: 2, low: 1 }
/** Quick tasks rank above every priority. */
const QUICK_RANK = 4

export interface OrderedTask {
  priority: TaskPriority | null
  mood?: TaskMood | null
  quickMinutes?: number | null
  status?: TaskStatus
}

export function priorityRank(priority: TaskPriority | null): number {
  return priority ? PRIORITY_RANK[priority] : 0
}

/** Mood group of a task (higher sits higher); done tasks are all in the regular group. */
export function moodTier(task: Pick<OrderedTask, 'mood' | 'status'>): number {
  if (task.status === 'completed' || !task.mood) return NO_MOOD_TIER
  return MOOD_TIER[task.mood]
}

/** Quick (with a timer) and not done yet. */
function isQuick(task: Pick<OrderedTask, 'quickMinutes' | 'status'>): boolean {
  return task.quickMinutes != null && task.status !== 'completed'
}

/** Mood group first, then quick, then priority: a higher rank sits higher in the column. */
export function taskRank(task: OrderedTask): number {
  const base = isQuick(task) ? QUICK_RANK : priorityRank(task.priority)
  return moodTier(task) * 10 + base
}

/**
 * Puts the mood groups and quick tasks in place while keeping the given order inside each group
 * (manual, by title, newest…). Used by every board column whatever the chosen sort.
 */
export function pinByMood<T extends Pick<OrderedTask, 'mood' | 'quickMinutes' | 'status'>>(
  list: readonly T[]
): T[] {
  const key = (task: T) => moodTier(task) * 2 + (isQuick(task) ? 1 : 0)
  // Array.prototype.sort is stable, so ties keep their order.
  return [...list].sort((a, b) => key(b) - key(a))
}
