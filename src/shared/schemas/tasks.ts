import { z } from 'zod'
import { idSchema } from './projects'

export const TASK_PRIORITIES = ['low', 'medium', 'high'] as const
/** `pending` is "doing" (shown on Daily Tasks); `todo` is a project backlog item, hidden there. */
export const TASK_STATUSES = ['pending', 'completed', 'todo'] as const
export const taskPrioritySchema = z.enum(TASK_PRIORITIES)
export const taskStatusSchema = z.enum(TASK_STATUSES)
export type TaskPriority = z.infer<typeof taskPrioritySchema>
export type TaskStatus = z.infer<typeof taskStatusSchema>

/**
 * How the user feels about a task. `excited` puts it above every other task of its column (quick
 * tasks included); `boring` and `blocked` (waiting on someone or something else) push it down,
 * `blocked` last. See `shared/utils/task-order.ts`.
 */
export const TASK_MOODS = ['excited', 'boring', 'blocked'] as const
export const taskMoodSchema = z.enum(TASK_MOODS)
export type TaskMood = z.infer<typeof taskMoodSchema>

/** Minutes a quick task can be given. */
export const QUICK_TASK_MINUTES = [15, 30, 45, 60] as const
export const quickMinutesSchema = z.union([
  z.literal(15),
  z.literal(30),
  z.literal(45),
  z.literal(60)
])
export type QuickMinutes = z.infer<typeof quickMinutesSchema>

/** Local calendar day, `YYYY-MM-DD`. */
export const isoDaySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')

export const taskSchema = z.object({
  id: idSchema,
  title: z.string(),
  description: z.string().nullable(),
  projectId: idSchema.nullable(),
  noteId: idSchema.nullable(),
  priority: taskPrioritySchema.nullable(),
  mood: taskMoodSchema.nullable(),
  status: taskStatusSchema,
  scheduledDate: isoDaySchema,
  completedAt: z.number().int().nullable(),
  /** Quick task: minutes it was given; null for a regular task. */
  quickMinutes: z.number().int().positive().nullable(),
  /** Epoch ms when the running timer ends (null while paused or without a timer). */
  timerEndsAt: z.number().int().nullable(),
  /** Time left while the timer is paused. */
  timerRemainingMs: z.number().int().nonnegative().nullable(),
  sortOrder: z.number().int(),
  /** Images attached to the task (listed with `tasks:attachments`). */
  attachmentCount: z.number().int().nonnegative(),
  /** `notely-asset://` URL of the first attached image (the card's thumbnail), or null. */
  coverUrl: z.string().nullable(),
  /** Tags of the shared tag list (`tags:list`). */
  tagIds: z.array(idSchema),
  createdAt: z.number().int(),
  updatedAt: z.number().int()
})
export type Task = z.infer<typeof taskSchema>

/** Image formats a task can hold (shown in the app, so only what Chromium renders). */
export const TASK_ATTACHMENT_MIME_TYPES = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/bmp': '.bmp',
  'image/avif': '.avif'
} as const
export type TaskAttachmentMimeType = keyof typeof TASK_ATTACHMENT_MIME_TYPES
export const MAX_TASK_ATTACHMENTS = 30

export const taskAttachmentSchema = z.object({
  id: idSchema,
  taskId: idSchema,
  name: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  /** `notely-asset://attachments/<taskId>/<file>` for <img>. */
  url: z.string(),
  createdAt: z.number().int()
})
export type TaskAttachment = z.infer<typeof taskAttachmentSchema>

/** A pasted or dropped image, sent as bytes (the renderer never sends file paths). */
export const addTaskAttachmentInputSchema = z.object({
  taskId: idSchema,
  name: z.string().trim().min(1).max(255),
  mimeType: z.enum(
    Object.keys(TASK_ATTACHMENT_MIME_TYPES) as [TaskAttachmentMimeType, ...TaskAttachmentMimeType[]]
  ),
  dataBase64: z
    .string()
    .min(1)
    .max(36 * 1024 * 1024)
})
export type AddTaskAttachmentInput = z.infer<typeof addTaskAttachmentInputSchema>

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
  mood: taskMoodSchema.nullable().default(null),
  scheduledDate: isoDaySchema,
  /** New tasks are "Doing" unless created straight into the "To do" backlog. */
  status: z.enum(['pending', 'todo']).default('pending'),
  /** A quick task starts in "Doing" with its timer running, whatever `status` says. */
  quickMinutes: quickMinutesSchema.nullable().default(null)
})
export type CreateTaskInput = z.input<typeof createTaskInputSchema>

export const updateTaskInputSchema = z.object({
  id: idSchema,
  patch: z.object({
    title: titleSchema.optional(),
    description: descriptionSchema,
    projectId: idSchema.nullable().optional(),
    priority: taskPrioritySchema.nullable().optional(),
    mood: taskMoodSchema.nullable().optional(),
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

/** Quick task timer controls. `start` (re)starts it with `minutes` and moves the task to Doing. */
export const taskTimerInputSchema = z.discriminatedUnion('action', [
  z.object({ id: idSchema, action: z.literal('start'), minutes: quickMinutesSchema }),
  z.object({ id: idSchema, action: z.literal('pause') }),
  z.object({ id: idSchema, action: z.literal('resume') }),
  /** Gives one minute back (time lost to a distraction). */
  z.object({ id: idSchema, action: z.literal('add-minute') }),
  /** Turns the quick task back into a regular one. */
  z.object({ id: idSchema, action: z.literal('stop') })
])
export type TaskTimerInput = z.infer<typeof taskTimerInputSchema>

/** Quick tasks whose time ran out: they went back to "To do" with low priority. */
export const expiredTimersSchema = z.object({
  expired: z.array(taskSchema),
  /** When the next running timer ends (epoch ms), so the renderer can check again then. */
  nextEndsAt: z.number().int().nullable()
})

/** Days with tasks in a range, for the calendar ("To do" and "Doing" count as open). */
export const taskCalendarInputSchema = z.object({ from: isoDaySchema, to: isoDaySchema })
export const taskCalendarDaySchema = z.object({
  date: isoDaySchema,
  open: z.number().int().nonnegative(),
  completed: z.number().int().nonnegative()
})
export type TaskCalendarDay = z.infer<typeof taskCalendarDaySchema>

export const taskSummarySchema = z.object({
  pendingToday: z.number().int().nonnegative(),
  completedToday: z.number().int().nonnegative(),
  overdue: z.number().int().nonnegative(),
  /** Unfinished tasks (doing or to do) per project id; projects without any are left out. */
  openByProject: z.record(idSchema, z.number().int().nonnegative())
})
export type TaskSummary = z.infer<typeof taskSummarySchema>

export const countResultSchema = z.object({ count: z.number().int().nonnegative() })
