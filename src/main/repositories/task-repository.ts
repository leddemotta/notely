import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  sql
} from 'drizzle-orm'
import type { NotelyDatabase } from '@main/database/client'
import { tasks, type Task as TaskRow } from '@main/database/schemas'

export interface TaskInsert {
  id: string
  title: string
  description: string | null
  projectId: string | null
  noteId: string | null
  priority: TaskRow['priority']
  mood?: TaskRow['mood']
  scheduledDate: string
  sortOrder: number
  status?: TaskRow['status']
  quickMinutes?: number | null
  timerEndsAt?: Date | null
}

export type TaskPatch = Partial<
  Pick<
    TaskRow,
    | 'title'
    | 'description'
    | 'projectId'
    | 'noteId'
    | 'priority'
    | 'mood'
    | 'scheduledDate'
    | 'status'
    | 'completedAt'
    | 'sortOrder'
    | 'quickMinutes'
    | 'timerEndsAt'
    | 'timerRemainingMs'
  >
>

export class TaskRepository {
  constructor(private readonly db: NotelyDatabase) {}

  /** Tasks of a day for Daily Tasks; `todo` backlog items only show inside their project. */
  listByDate(date: string): TaskRow[] {
    return this.db
      .select()
      .from(tasks)
      .where(and(eq(tasks.scheduledDate, date), ne(tasks.status, 'todo')))
      .orderBy(asc(tasks.sortOrder), asc(tasks.createdAt))
      .all()
  }

  /** The "To do" tasks of one day, oldest first, whatever their project. */
  listTodoByDate(date: string): TaskRow[] {
    return this.db
      .select()
      .from(tasks)
      .where(and(eq(tasks.scheduledDate, date), eq(tasks.status, 'todo')))
      .orderBy(asc(tasks.createdAt))
      .all()
  }

  /** Every "To do" backlog task, oldest first, whatever its project or day. */
  listBacklog(limit: number): TaskRow[] {
    return this.db
      .select()
      .from(tasks)
      .where(eq(tasks.status, 'todo'))
      .orderBy(asc(tasks.createdAt))
      .limit(limit)
      .all()
  }

  listByProject(projectId: string, limit: number): TaskRow[] {
    return this.db
      .select()
      .from(tasks)
      .where(eq(tasks.projectId, projectId))
      .orderBy(desc(tasks.scheduledDate), asc(tasks.status), asc(tasks.sortOrder))
      .limit(limit)
      .all()
  }

  get(id: string): TaskRow | null {
    return this.db.select().from(tasks).where(eq(tasks.id, id)).get() ?? null
  }

  insert(values: TaskInsert): TaskRow {
    this.db.insert(tasks).values(values).run()
    return this.get(values.id)!
  }

  /** Unfinished tasks whose quick timer is running and has reached `now`. */
  listExpiredTimers(now: Date): TaskRow[] {
    return this.db
      .select()
      .from(tasks)
      .where(
        and(
          isNotNull(tasks.timerEndsAt),
          lte(tasks.timerEndsAt, now),
          ne(tasks.status, 'completed')
        )
      )
      .orderBy(asc(tasks.timerEndsAt))
      .all()
  }

  /** When the soonest running quick timer of an unfinished task ends. */
  nextTimerEnd(): Date | null {
    const row = this.db
      .select({ endsAt: tasks.timerEndsAt })
      .from(tasks)
      .where(and(isNotNull(tasks.timerEndsAt), ne(tasks.status, 'completed')))
      .orderBy(asc(tasks.timerEndsAt))
      .limit(1)
      .get()
    return row?.endsAt ?? null
  }

  /** Open and completed task counts per day between `from` and `to` (inclusive). */
  calendar(from: string, to: string): Array<{ date: string; open: number; completed: number }> {
    return this.db
      .select({
        date: tasks.scheduledDate,
        open: sql<number>`sum(case when ${tasks.status} != 'completed' then 1 else 0 end)`,
        completed: sql<number>`sum(case when ${tasks.status} = 'completed' then 1 else 0 end)`
      })
      .from(tasks)
      .where(and(gte(tasks.scheduledDate, from), lte(tasks.scheduledDate, to)))
      .groupBy(tasks.scheduledDate)
      .orderBy(asc(tasks.scheduledDate))
      .all()
      .map((row) => ({ date: row.date, open: Number(row.open), completed: Number(row.completed) }))
  }

  update(id: string, patch: TaskPatch): TaskRow | null {
    const clean = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined)
    )
    if (Object.keys(clean).length > 0) {
      this.db
        .update(tasks)
        .set({ ...clean, updatedAt: new Date() })
        .where(eq(tasks.id, id))
        .run()
    }
    return this.get(id)
  }

  delete(id: string): void {
    this.db.delete(tasks).where(eq(tasks.id, id)).run()
  }

  nextSortOrder(date: string): number {
    const row = this.db
      .select({ value: sql<number>`coalesce(max(${tasks.sortOrder}), -1) + 1` })
      .from(tasks)
      .where(eq(tasks.scheduledDate, date))
      .get()
    return row?.value ?? 0
  }

  /** Makes room after `sortOrder` on `date` so a task can be inserted right after another. */
  shiftAfter(date: string, sortOrder: number): void {
    this.db
      .update(tasks)
      .set({ sortOrder: sql`${tasks.sortOrder} + 1` })
      .where(and(eq(tasks.scheduledDate, date), gt(tasks.sortOrder, sortOrder)))
      .run()
  }

  setOrders(orderedIds: string[]): void {
    this.db.transaction((tx) => {
      orderedIds.forEach((id, index) => {
        tx.update(tasks).set({ sortOrder: index }).where(eq(tasks.id, id)).run()
      })
    })
  }

  /**
   * Moves the given unfinished ("To do" or "Doing") tasks to `to`, appended after that day's tasks
   * in their current order; completed and unknown ids are skipped. Returns how many moved.
   */
  reschedule(ids: string[], to: string): number {
    if (ids.length === 0) return 0
    const rows = this.db
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(inArray(tasks.id, ids), ne(tasks.status, 'completed')))
      .orderBy(asc(tasks.scheduledDate), asc(tasks.sortOrder), asc(tasks.createdAt))
      .all()
    if (rows.length === 0) return 0
    let next = this.nextSortOrder(to)
    this.db.transaction((tx) => {
      for (const { id } of rows) {
        tx.update(tasks)
          .set({ scheduledDate: to, sortOrder: next, updatedAt: new Date() })
          .where(eq(tasks.id, id))
          .run()
        next += 1
      }
    })
    return rows.length
  }

  /** Gives every task without a project to `projectId` (the General project). */
  adoptOrphans(projectId: string): number {
    const result = this.db
      .update(tasks)
      .set({ projectId, updatedAt: new Date() })
      .where(isNull(tasks.projectId))
      .run()
    return result.changes
  }

  /**
   * A `todo` task only shows inside its project; when it loses the project (the project was
   * deleted) it becomes a doing task again so it is never hidden. Returns how many changed.
   */
  releaseOrphanTodos(): number {
    const result = this.db
      .update(tasks)
      .set({ status: 'pending', updatedAt: new Date() })
      .where(and(eq(tasks.status, 'todo'), isNull(tasks.projectId)))
      .run()
    return result.changes
  }

  /**
   * Moves every unfinished ("To do" or "Doing") task scheduled before `today` to `today`, appended
   * after today's tasks in their original order (oldest day first). Returns how many moved.
   */
  carryOverUnfinished(today: string): number {
    const pending = this.db
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(lt(tasks.scheduledDate, today), ne(tasks.status, 'completed')))
      .orderBy(asc(tasks.scheduledDate), asc(tasks.sortOrder))
      .all()
    if (pending.length === 0) return 0
    let next = this.nextSortOrder(today)
    this.db.transaction((tx) => {
      for (const { id } of pending) {
        tx.update(tasks)
          .set({ scheduledDate: today, sortOrder: next, updatedAt: new Date() })
          .where(eq(tasks.id, id))
          .run()
        next += 1
      }
    })
    return pending.length
  }

  deleteCompleted(date: string): number {
    const completed = this.db
      .select({ value: count() })
      .from(tasks)
      .where(and(eq(tasks.scheduledDate, date), eq(tasks.status, 'completed')))
      .get()
    this.db
      .delete(tasks)
      .where(and(eq(tasks.scheduledDate, date), eq(tasks.status, 'completed')))
      .run()
    return completed?.value ?? 0
  }

  summary(today: string): {
    pendingToday: number
    completedToday: number
    overdue: number
    openByProject: Record<string, number>
  } {
    const countWhere = (condition: ReturnType<typeof and>) =>
      this.db.select({ value: count() }).from(tasks).where(condition).get()?.value ?? 0
    const openRows = this.db
      .select({ projectId: tasks.projectId, value: count() })
      .from(tasks)
      .where(and(isNotNull(tasks.projectId), ne(tasks.status, 'completed')))
      .groupBy(tasks.projectId)
      .all()
    const openByProject: Record<string, number> = {}
    for (const row of openRows) if (row.projectId) openByProject[row.projectId] = row.value
    return {
      openByProject,
      // Open today: "To do" and "Doing".
      pendingToday: countWhere(and(eq(tasks.scheduledDate, today), ne(tasks.status, 'completed'))),
      completedToday: countWhere(
        and(eq(tasks.scheduledDate, today), eq(tasks.status, 'completed'))
      ),
      overdue: countWhere(and(lt(tasks.scheduledDate, today), eq(tasks.status, 'pending')))
    }
  }

  /** Days (descending) that have at least one task, for history navigation. */
  daysWithTasks(before: string, limit: number): string[] {
    return this.db
      .selectDistinct({ day: tasks.scheduledDate })
      .from(tasks)
      .where(and(lt(tasks.scheduledDate, before), ne(tasks.status, 'todo')))
      .orderBy(desc(tasks.scheduledDate))
      .limit(limit)
      .all()
      .map((row) => row.day)
  }

  /** Days (ascending) from `from` onwards that have tasks. */
  upcomingDays(from: string, limit: number): string[] {
    return this.db
      .selectDistinct({ day: tasks.scheduledDate })
      .from(tasks)
      .where(and(gte(tasks.scheduledDate, from), ne(tasks.status, 'todo')))
      .orderBy(asc(tasks.scheduledDate))
      .limit(limit)
      .all()
      .map((row) => row.day)
  }
}
