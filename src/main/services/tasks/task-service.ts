import { randomUUID } from 'node:crypto'
import { GENERAL_PROJECT_ID } from '@shared/constants/projects'
import type { CreateTaskInput, Task, TaskSummary, UpdateTaskInput } from '@shared/schemas/tasks'
import { createTaskInputSchema, updateTaskInputSchema } from '@shared/schemas/tasks'
import type { Task as TaskRow } from '@main/database/schemas'
import { TaskRepository } from '@main/repositories/task-repository'
import { ProjectRepository } from '@main/repositories/project-repository'
import { NoteRepository } from '@main/repositories/note-repository'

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

/**
 * Where a task belongs among the other open tasks of its day when it is created or changes
 * priority: right after the last open task of the same or a higher priority (so tasks of one
 * priority keep their manual order and the newest goes last), otherwise before the first open
 * task. Completed tasks are left where they are. Returns the ids of the day in their new order.
 */
export function placeByPriority<T extends Pick<TaskRow, 'id' | 'priority' | 'status'>>(
  day: readonly T[],
  task: T
): string[] {
  const others = day.filter((item) => item.id !== task.id)
  const rank = priorityRank(task.priority)
  let insertAt = -1
  for (let index = others.length - 1; index >= 0; index -= 1) {
    const item = others[index]
    if (item.status !== 'completed' && priorityRank(item.priority) >= rank) {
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
    private readonly notes: NoteRepository
  ) {}

  list(query: { date?: string; projectId?: string; status?: 'todo'; limit: number }): Task[] {
    if (query.status === 'todo' && !query.projectId) {
      if (query.date) return this.tasks.listTodoByDate(query.date).map(toDto)
      return this.tasks.listBacklog(query.limit).map(toDto)
    }
    if (query.projectId) return this.tasks.listByProject(query.projectId, query.limit).map(toDto)
    if (query.date) return this.tasks.listByDate(query.date).map(toDto)
    return []
  }

  get(id: string): Task {
    const row = this.tasks.get(id)
    if (!row) throw new TaskError('NOT_FOUND', `Task ${id} not found`)
    return toDto(row)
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
      status: data.status
    })
    return toDto(this.sortIntoDay(row))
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
    }
    const day = patch.scheduledDate ?? current.scheduledDate
    // A task that changes day, or comes back from "To do", goes to the end of that day's list.
    if (day !== current.scheduledDate || (current.status === 'todo' && nextStatus !== 'todo')) {
      changes.sortOrder = this.tasks.nextSortOrder(day)
    }
    const updated = this.tasks.update(id, changes)!
    // A new priority moves the task to its group so the day stays sorted high to low.
    const priorityChanged = patch.priority !== undefined && patch.priority !== current.priority
    return toDto(priorityChanged ? this.sortIntoDay(updated) : updated)
  }

  toggle(id: string): Task {
    const current = this.tasks.get(id)
    if (!current) throw new TaskError('NOT_FOUND', `Task ${id} not found`)
    // Checking a doing or to-do task completes it; unchecking brings it back as doing.
    const completed = current.status !== 'completed'
    return toDto(
      this.tasks.update(id, {
        status: completed ? 'completed' : 'pending',
        completedAt: completed ? new Date() : null
      })!
    )
  }

  delete(id: string): void {
    if (!this.tasks.get(id)) throw new TaskError('NOT_FOUND', `Task ${id} not found`)
    this.tasks.delete(id)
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
      return toDto(this.sortIntoDay(row))
    }
    this.tasks.shiftAfter(source.scheduledDate, source.sortOrder)
    const row = this.tasks.insert({
      ...base,
      scheduledDate: source.scheduledDate,
      sortOrder: source.sortOrder + 1,
      status: source.status === 'todo' ? 'todo' : 'pending'
    })
    return toDto(row)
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
    return this.tasks.deleteCompleted(date)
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

export function toDto(row: TaskRow): Task {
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
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime()
  }
}
