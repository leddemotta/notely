import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { createdAt, id, sortOrder, updatedAt } from './columns'
import { projects } from './projects'
import { notes } from './notes'

export const TASK_PRIORITIES = ['low', 'medium', 'high'] as const
/** `pending` is "doing" (shown on Daily Tasks); `todo` is a project backlog item, hidden there. */
export const TASK_STATUSES = ['pending', 'completed', 'todo'] as const

export const tasks = sqliteTable(
  'tasks',
  {
    id: id(),
    title: text('title').notNull(),
    description: text('description'),
    projectId: text('project_id').references(() => projects.id, { onDelete: 'set null' }),
    /** Note the task was created from, when created through "Create Task" in the editor. */
    noteId: text('note_id').references(() => notes.id, { onDelete: 'set null' }),
    priority: text('priority', { enum: TASK_PRIORITIES }),
    status: text('status', { enum: TASK_STATUSES }).notNull().default('pending'),
    /** Local calendar day in ISO format (YYYY-MM-DD). */
    scheduledDate: text('scheduled_date').notNull(),
    completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
    /**
     * Quick task: the minutes it was given (15, 30, 45 or 60). Set while the timer exists; quick
     * tasks sit above every priority. `timerEndsAt` is set while it runs, `timerRemainingMs` while
     * it is paused.
     */
    quickMinutes: integer('quick_minutes'),
    timerEndsAt: integer('timer_ends_at', { mode: 'timestamp_ms' }),
    timerRemainingMs: integer('timer_remaining_ms'),
    sortOrder: sortOrder(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [
    index('tasks_scheduled_date_idx').on(table.scheduledDate, table.status),
    index('tasks_project_id_idx').on(table.projectId),
    index('tasks_note_id_idx').on(table.noteId)
  ]
)

export type Task = typeof tasks.$inferSelect
export type NewTask = typeof tasks.$inferInsert
