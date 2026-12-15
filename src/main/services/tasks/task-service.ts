import { randomUUID } from 'node:crypto'
import { GENERAL_PROJECT_ID } from '@shared/constants/projects'
import type {
  CreateTaskInput,
  Task,
  TaskCalendarDay,
  TaskSummary,
  TaskTimerInput,
  UpdateTaskInput
} from '@shared/schemas/tasks'
import {
  createTaskInputSchema,
  taskTimerInputSchema,
  updateTaskInputSchema
} from '@shared/schemas/tasks'
import type { Task as TaskRow } from '@main/database/schemas'
import { TaskRepository } from '@main/repositories/task-repository'
import { ProjectRepository } from '@main/repositories/project-repository'
import { NoteRepository } from '@main/repositories/note-repository'

/** Optional collaborators: attachments and tags live in their own services. */
export interface TaskExtras {
  attachmentCounts?: (taskIds: string[]) => Map<string, number>
  /** URL of each task's first image (card thumbnail). */
  coverUrls?: (taskIds: string[]) => Map<string, string>
  tagIds?: (taskIds: string[]) => Map<string, string[]>
  /** Tasks were deleted: drop their files and tag links. */
  onDeleted?: (taskIds: string[]) => void
  /** A copy was made: copy what belongs to the task (tags). */
  onDuplicated?: (sourceId: string, copyId: string) => void
}

export class TaskError extends Error {
  constructor(
    readonly code: 'NOT_FOUND' | 'INVALID',
    message: string
  ) {
    super(message)
    this.name = 'TaskError'
  }
}

/** Local calendar day for "today" (the renderer sends its own day; this is only for summaries). */
export function localToday(now = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Higher priorities sit higher in a day's list; no priority sorts last. */
const PRIORITY_RANK: Record<NonNullable<TaskRow['priority']>, number> = {
  high: 3,
  medium: 2,
  low: 1
}

export function priorityRank(priority: TaskRow['priority']): number {
  return priority ? PRIORITY_RANK[priority] : 0
}

/** Quick tasks (with a timer) rank above every priority. */
const QUICK_RANK = 4
const MINUTE_MS = 60_000
/** Upper bound for a quick timer after giving minutes back. */
const MAX_TIMER_MS = 3 * 60 * MINUTE_MS

type RankedTask = Pick<TaskRow, 'priority'> & { quickMinutes?: number | null }

export function taskRank(task: RankedTask): number {
  return task.quickMinutes != null ? QUICK_RANK : priorityRank(task.priority)
}

/**
 * Where a task belongs among the other open tasks of its day when it is created or changes
 * priority: right after the last open task of the same or a higher priority (so tasks of one
 * priority keep their manual order and the newest goes last), otherwise before the first open
 * task. Completed tasks are left where they are. Returns the ids of the day in their new order.
 */
export function placeByPriority<T extends Pick<TaskRow, 'id' | 'status'> & RankedTask>(
  day: readonly T[],
  task: T
): string[] {
  const others = day.filter((item) => item.id !== task.id)
  const rank = taskRank(task)
  let insertAt = -1
  for (let index = others.length - 1; index >= 0; index -= 1) {
    const item = others[index]
    if (item.status !== 'completed' && taskRank(item) >= rank) {
      insertAt = index + 1
      break
    }
  }
  if (insertAt === -1) {
    const firstOpen = others.findIndex((item) => item.status !== 'completed')
    insertAt = firstOpen === -1 ? others.length : firstOpen
  }
  const ordered = [...others]
  ordered.splice(insertAt, 0, task)
  return ordered.map((item) => item.id)
}

export class TaskService {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    private readonly notes: NoteRepository,
    private readonly extras: TaskExtras = {}
  ) {}

  /** A row as sent to the renderer, with its attachment count and tags. */
  private dto(row: TaskRow): Task {
    return this.dtos([row])[0]
  }

  private dtos(rows: TaskRow[]): Task[] {
    if (rows.length === 0) return []
    const ids = rows.map((row) => row.id)
    const counts = this.extras.attachmentCounts?.(ids)
    const withImages = counts ? ids.filter((id) => (counts.get(id) ?? 0) > 0) : []
    const covers = withImages.length > 0 ? this.extras.coverUrls?.(withImages) : undefined
    const tagIds = this.extras.tagIds?.(ids)
    return rows.map((row) =>
      toDto(row, {
        attachmentCount: counts?.get(row.id) ?? 0,
        coverUrl: covers?.get(row.id) ?? null,
        tagIds: tagIds?.get(row.id) ?? []
      })
    )
  }

  list(query: { date?: string; projectId?: string; status?: 'todo'; limit: number }): Task[] {
    if (query.status === 'todo' && !query.projectId) {
      if (query.date) return this.dtos(this.tasks.listTodoByDate(query.date))
      return this.dtos(this.tasks.listBacklog(query.limit))
    }
    if (query.projectId) return this.dtos(this.tasks.listByProject(query.projectId, query.limit))
    if (query.date) return this.dtos(this.tasks.listByDate(query.date))
    return []
  }

  get(id: string): Task {
    const row = this.tasks.get(id)
    if (!row) throw new TaskError('NOT_FOUND', `Task ${id} not found`)
    return this.dto(row)
  }

  create(input: CreateTaskInput): Task {
    const data = createTaskInputSchema.parse(input)
    this.assertRelations(data.projectId, data.noteId)
    const projectId = this.resolveProject(data.projectId)
    // "To do" lives in a project's backlog, so it needs one (General when none is picked).
    if (data.status === 'todo' && !projectId) {
      throw new TaskError('INVALID', 'A to-do task needs a project')
    }
    const row = this.tasks.insert({
      id: randomUUID(),
      title: data.title,
      description: data.description,
      projectId,
      noteId: data.noteId,
      priority: data.priority,
      scheduledDate: data.scheduledDate,
      sortOrder: this.tasks.nextSortOrder(data.scheduledDate),
      // A quick task is worked on right away: it starts in "Doing" with its timer running.
      status: data.quickMinutes ? 'pending' : data.status,
      quickMinutes: data.quickMinutes,
      timerEndsAt: data.quickMinutes ? new Date(Date.now() + data.quickMinutes * MINUTE_MS) : null
    })
    return this.dto(this.sortIntoDay(row))
  }

  /** Moves a doing task to its priority group within the day and returns the refreshed row. */
  private sortIntoDay(row: TaskRow): TaskRow {
    if (row.status !== 'pending') return row
    this.tasks.setOrders(placeByPriority(this.tasks.listByDate(row.scheduledDate), row))
    return this.tasks.get(row.id) ?? row
  }

  update(input: UpdateTaskInput): Task {
    const { id, patch } = updateTaskInputSchema.parse(input)
    const current = this.tasks.get(id)
    if (!current) throw new TaskError('NOT_FOUND', `Task ${id} not found`)
    this.assertRelations(patch.projectId ?? null, null)
    const changes: Parameters<TaskRepository['update']>[1] = { ...patch }
    // Removing the project sends the task to General instead of leaving it without one.
    if (patch.projectId === null) changes.projectId = this.resolveProject(null)
    const projectId = changes.projectId !== undefined ? changes.projectId : current.projectId
    const status = patch.status ?? current.status
    // "To do" lives only in the project's Tasks tab, so it needs a project.
    if (status === 'todo' && !projectId) {
      if (patch.status === 'todo') throw new TaskError('INVALID', 'A to-do task needs a project')
      changes.status = 'pending'
    }
    const nextStatus = changes.status ?? current.status
    if (nextStatus !== current.status) {
      changes.completedAt = nextStatus === 'completed' ? new Date() : null
      Object.assign(changes, timerOnStatusChange(current, nextStatus, Date.now()))
    }
    const day = patch.scheduledDate ?? current.scheduledDate
    // A task that changes day, or comes back from "To do", goes to the end of that day's list.
    if (day !== current.scheduledDate || (current.status === 'todo' && nextStatus !== 'todo')) {
      changes.sortOrder = this.tasks.nextSortOrder(day)
    }
    const updated = this.tasks.update(id, changes)!
    // A new priority moves the task to its group so the day stays sorted high to low.
    const priorityChanged = patch.priority !== undefined && patch.priority !== current.priority
    return this.dto(priorityChanged ? this.sortIntoDay(updated) : updated)
  }

  toggle(id: string): Task {
    const current = this.tasks.get(id)
    if (!current) throw new TaskError('NOT_FOUND', `Task ${id} not found`)
    // Checking a doing or to-do task completes it; unchecking brings it back as doing.
    const completed = current.status !== 'completed'
    const status = completed ? 'completed' : 'pending'
    return this.dto(
      this.tasks.update(id, {
        status,
        completedAt: completed ? new Date() : null,
        ...timerOnStatusChange(current, status, Date.now())
      })!
    )
  }

  /** Starts, pauses, resumes, extends or stops a quick task's timer. */
  timer(input: TaskTimerInput, now = Date.now()): Task {
    const data = taskTimerInputSchema.parse(input)
    const current = this.tasks.get(data.id)
    if (!current) throw new TaskError('NOT_FOUND', `Task ${data.id} not found`)
    const running = current.timerEndsAt !== null
    const left = running
      ? Math.max(0, current.timerEndsAt!.getTime() - now)
      : (current.timerRemainingMs ?? 0)
    const toDoing = (): Parameters<TaskRepository['update']>[1] =>
      current.status === 'pending'
        ? {}
        : {
            status: 'pending',
            completedAt: null,
            sortOrder: this.tasks.nextSortOrder(current.scheduledDate)
          }
    let changes: Parameters<TaskRepository['update']>[1]
    switch (data.action) {
      case 'start':
        changes = {
          ...toDoing(),
          quickMinutes: data.minutes,
          timerEndsAt: new Date(now + data.minutes * MINUTE_MS),
          timerRemainingMs: null
        }
        break
      case 'pause':
        if (!running) return this.dto(current)
        changes = { timerEndsAt: null, timerRemainingMs: left }
        break
      case 'resume':
        if (running || current.timerRemainingMs === null) return this.dto(current)
        changes = { ...toDoing(), timerEndsAt: new Date(now + left), timerRemainingMs: null }
        break
      case 'add-minute': {
        if (current.quickMinutes === null) return this.dto(current)
        const next = Math.min(left + MINUTE_MS, MAX_TIMER_MS)
        changes = running ? { timerEndsAt: new Date(now + next) } : { timerRemainingMs: next }
        break
      }
      case 'stop':
        changes = { quickMinutes: null, timerEndsAt: null, timerRemainingMs: null }
        break
    }
    const updated = this.tasks.update(current.id, changes)!
    // Becoming (or no longer being) a quick task changes its place in the day.
    const rankChanged = taskRank(updated) !== taskRank(current) || changes.status !== undefined
    return this.dto(rankChanged ? this.sortIntoDay(updated) : updated)
  }

  /**
   * Quick tasks whose time ran out without being completed go back to "To do" with low priority
   * and become regular tasks. Returns them.
   */
  expireTimers(now = Date.now()): Task[] {
    return this.tasks.listExpiredTimers(new Date(now)).map((row) => {
      const projectId = this.resolveProject(row.projectId)
      return this.dto(
        this.tasks.update(row.id, {
          projectId,
          // "To do" needs a project; without General the task stays in "Doing".
          status: projectId ? 'todo' : 'pending',
          priority: 'low',
          completedAt: null,
          quickMinutes: null,
          timerEndsAt: null,
          timerRemainingMs: null
        })!
      )
    })
  }

  /** Epoch ms when the soonest running timer ends, or null. */
  nextTimerEnd(): number | null {
    return this.tasks.nextTimerEnd()?.getTime() ?? null
  }

  calendar(from: string, to: string): TaskCalendarDay[] {
    return this.tasks.calendar(from, to)
  }

  delete(id: string): void {
    if (!this.tasks.get(id)) throw new TaskError('NOT_FOUND', `Task ${id} not found`)
    this.tasks.delete(id)
    this.extras.onDeleted?.([id])
  }

  /**
   * Copies a task. On the same day the copy sits right after the source; on another day it is a
   * new "Doing" task placed by priority like any other, so a "To do" copy becomes "Doing" there.
   */
  duplicate(id: string, scheduledDate?: string): Task {
    const source = this.tasks.get(id)
    if (!source) throw new TaskError('NOT_FOUND', `Task ${id} not found`)
    const base = {
      id: randomUUID(),
      title: source.title,
      description: source.description,
      projectId: this.resolveProject(source.projectId),
      noteId: source.noteId,
      priority: source.priority
    }
    if (scheduledDate !== undefined && scheduledDate !== source.scheduledDate) {
      const row = this.tasks.insert({
        ...base,
        scheduledDate,
        sortOrder: this.tasks.nextSortOrder(scheduledDate),
        status: 'pending'
      })
      this.extras.onDuplicated?.(source.id, row.id)
      return this.dto(this.sortIntoDay(row))
    }
    this.tasks.shiftAfter(source.scheduledDate, source.sortOrder)
    const row = this.tasks.insert({
      ...base,
      scheduledDate: source.scheduledDate,
      sortOrder: source.sortOrder + 1,
      status: source.status === 'todo' ? 'todo' : 'pending'
    })
    this.extras.onDuplicated?.(source.id, row.id)
    return this.dto(row)
  }

  reorder(date: string, orderedIds: string[]): void {
    const known = new Set(this.tasks.listByDate(date).map((task) => task.id))
    this.tasks.setOrders(orderedIds.filter((id) => known.has(id)))
  }

  /** Moves unfinished tasks (a whole board column) to another day. */
  reschedule(ids: string[], to: string): number {
    return this.tasks.reschedule(ids, to)
  }

  /** Unfinished tasks from past days follow the user to today until they are completed. */
  carryOver(today: string): number {
    this.adoptOrphans()
    this.expireTimers()
    this.tasks.releaseOrphanTodos()
    return this.tasks.carryOverUnfinished(today)
  }

  /**
   * Tasks without a project (older data, or whose project was deleted) move to the General
   * project when it exists. Returns how many moved.
   */
  adoptOrphans(): number {
    const general = this.resolveProject(null)
    return general ? this.tasks.adoptOrphans(general) : 0
  }

  /** A task without a project belongs to General, when that project exists. */
  private resolveProject(projectId: string | null): string | null {
    if (projectId) return projectId
    return this.projects.get(GENERAL_PROJECT_ID) ? GENERAL_PROJECT_ID : null
  }

  clearCompleted(date: string): number {
    const ids = this.tasks
      .listByDate(date)
      .filter((task) => task.status === 'completed')
      .map((task) => task.id)
    const removed = this.tasks.deleteCompleted(date)
    if (ids.length > 0) this.extras.onDeleted?.(ids)
    return removed
  }

  summary(today: string): TaskSummary {
    return this.tasks.summary(today)
  }

  history(before: string, limit = 60): string[] {
    return this.tasks.daysWithTasks(before, limit)
  }

  upcoming(from: string, limit = 60): string[] {
    return this.tasks.upcomingDays(from, limit)
  }

  private assertRelations(projectId: string | null, noteId: string | null): void {
    if (projectId && !this.projects.get(projectId)) {
      throw new TaskError('INVALID', 'Project not found')
    }
    if (noteId && !this.notes.get(noteId)) throw new TaskError('INVALID', 'Note not found')
  }
}

/**
 * What happens to a quick timer when the task changes status: completing it ends the timer (it
 * becomes a regular task) and moving it to "To do" pauses a running one.
 */
export function timerOnStatusChange(
  current: Pick<TaskRow, 'quickMinutes' | 'timerEndsAt' | 'timerRemainingMs'>,
  status: TaskRow['status'],
  now: number
): Pick<TaskRow, 'quickMinutes' | 'timerEndsAt' | 'timerRemainingMs'> | Record<string, never> {
  if (current.quickMinutes === null) return {}
  if (status === 'completed')
    return { quickMinutes: null, timerEndsAt: null, timerRemainingMs: null }
  if (status === 'todo' && current.timerEndsAt) {
    return {
      quickMinutes: current.quickMinutes,
      timerEndsAt: null,
      timerRemainingMs: Math.max(0, current.timerEndsAt.getTime() - now)
    }
  }
  return {}
}

export function toDto(
  row: TaskRow,
  extras: { attachmentCount: number; coverUrl: string | null; tagIds: string[] } = {
    attachmentCount: 0,
    coverUrl: null,
    tagIds: []
  }
): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    projectId: row.projectId,
    noteId: row.noteId,
    priority: row.priority,
    status: row.status,
    scheduledDate: row.scheduledDate,
    completedAt: row.completedAt ? row.completedAt.getTime() : null,
    quickMinutes: row.quickMinutes,
    timerEndsAt: row.timerEndsAt ? row.timerEndsAt.getTime() : null,
    timerRemainingMs: row.timerRemainingMs,
    sortOrder: row.sortOrder,
    attachmentCount: extras.attachmentCount,
    coverUrl: extras.coverUrl,
    tagIds: extras.tagIds,
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime()
  }
}
