import { z } from 'zod'
import { idSchema } from './projects'

export const TASK_PRIORITIES = ['low', 'medium', 'high'] as const
/** `pending` is "doing" (shown on Daily Tasks); `todo` is a project backlog item, hidden there. */
export const TASK_STATUSES = ['pending', 'completed', 'todo'] as const
export const taskPrioritySchema = z.enum(TASK_PRIORITIES)
export const taskStatusSchema = z.enum(TASK_STATUSES)
export type TaskPriority = z.infer<typeof taskPrioritySchema>
export type TaskStatus = z.infer<typeof taskStatusSchema>

/** Local calendar day, `YYYY-MM-DD`. */
export const isoDaySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')

export const taskSchema = z.object({
  id: idSchema,
  title: z.string(),
  description: z.string().nullable(),
  projectId: idSchema.nullable(),
  noteId: idSchema.nullable(),
  priority: taskPrioritySchema.nullable(),
  status: taskStatusSchema,
  scheduledDate: isoDaySchema,
  completedAt: z.number().int().nullable(),
  sortOrder: z.number().int(),
  createdAt: z.number().int(),
  updatedAt: z.number().int()
})
export type Task = z.infer<typeof taskSchema>

const titleSchema = z.string().trim().min(1).max(500)
const descriptionSchema = z
  .string()
  .trim()
  .max(5000)
  .nullable()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : null))

export const createTaskInputSchema = z.object({
  title: titleSchema,
  description: descriptionSchema,
  projectId: idSchema.nullable().default(null),
  noteId: idSchema.nullable().default(null),
  priority: taskPrioritySchema.nullable().default(null),
  scheduledDate: isoDaySchema,
  /** New tasks are "Doing" unless created straight into the "To do" backlog. */
  status: z.enum(['pending', 'todo']).default('pending')
})
export type CreateTaskInput = z.input<typeof createTaskInputSchema>

export const updateTaskInputSchema = z.object({
  id: idSchema,
  patch: z.object({
    title: titleSchema.optional(),
    description: descriptionSchema,
    projectId: idSchema.nullable().optional(),
    priority: taskPrioritySchema.nullable().optional(),
    scheduledDate: isoDaySchema.optional(),
    status: taskStatusSchema.optional()
  })
})
export type UpdateTaskInput = z.input<typeof updateTaskInputSchema>

/** Copy a task; without `scheduledDate` the copy lands right after the source on the same day. */
export const duplicateTaskInputSchema = z.object({
  id: z.string().uuid(),
  scheduledDate: isoDaySchema.optional()
})
export type DuplicateTaskInput = z.infer<typeof duplicateTaskInputSchema>

export const taskListQuerySchema = z.object({
  /** Tasks scheduled on this day. */
  date: isoDaySchema.optional(),
  /** Tasks linked to this project (any day). */
  projectId: idSchema.optional(),
  /**
   * "To do" tasks of every project, for the Daily Tasks board: those of `date` when it is given,
   * otherwise all of them.
   */
  status: z.literal('todo').optional(),
  limit: z.number().int().min(1).max(2000).default(500)
})

export const reorderTasksInputSchema = z.object({
  date: isoDaySchema,
  orderedIds: z.array(idSchema).max(2000)
})

/** Move unfinished tasks (the cards of a board column) to another day. */
export const rescheduleTasksInputSchema = z.object({
  ids: z.array(idSchema).min(1).max(2000),
  to: isoDaySchema
})

export const taskSummarySchema = z.object({
  pendingToday: z.number().int().nonnegative(),
  completedToday: z.number().int().nonnegative(),
  overdue: z.number().int().nonnegative(),
  /** Unfinished tasks (doing or to do) per project id; projects without any are left out. */
  openByProject: z.record(idSchema, z.number().int().nonnegative())
})
export type TaskSummary = z.infer<typeof taskSummarySchema>

export const countResultSchema = z.object({ count: z.number().int().nonnegative() })
