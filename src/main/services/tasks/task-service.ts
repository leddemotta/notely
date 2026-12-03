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

export class TaskService {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    private readonly notes: NoteRepository
  ) {}

  list(query: { date?: string; projectId?: string; limit: number }): Task[] {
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
    const row = this.tasks.insert({
      id: randomUUID(),
      title: data.title,
      description: data.description,
      projectId: this.resolveProject(data.projectId),
      noteId: data.noteId,
      priority: data.priority,
      scheduledDate: data.scheduledDate,
      sortOrder: this.tasks.nextSortOrder(data.scheduledDate)
    })
    return toDto(row)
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
    return toDto(this.tasks.update(id, changes)!)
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

  duplicate(id: string): Task {
    const source = this.tasks.get(id)
    if (!source) throw new TaskError('NOT_FOUND', `Task ${id} not found`)
    this.tasks.shiftAfter(source.scheduledDate, source.sortOrder)
    const row = this.tasks.insert({
      id: randomUUID(),
      title: source.title,
      description: source.description,
      projectId: this.resolveProject(source.projectId),
      noteId: source.noteId,
      priority: source.priority,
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

  movePending(from: string, to: string): number {
    if (from === to) return 0
    return this.tasks.movePending(from, to)
  }

  /** Unfinished tasks from past days follow the user to today until they are completed. */
  carryOver(today: string): number {
    this.adoptOrphans()
    this.tasks.releaseOrphanTodos()
    return this.tasks.carryOverPending(today)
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
