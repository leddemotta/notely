import { z } from 'zod'

export const PROJECT_STATUSES = ['active', 'paused', 'completed', 'archived'] as const
export const projectStatusSchema = z.enum(PROJECT_STATUSES)
export type ProjectStatus = z.infer<typeof projectStatusSchema>

export const idSchema = z.string().min(1).max(64)

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null))

const optionalUrl = z
  .string()
  .trim()
  .max(2048)
  .nullable()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : null))
  .refine(
    (value) => {
      if (value === null) return true
      try {
        const parsed = new URL(value)
        return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      } catch {
        return false
      }
    },
    { message: 'Must be an http(s) URL' }
  )

const colorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .nullable()
  .optional()
  .transform((value) => value ?? null)

export const projectSchema = z.object({
  id: idSchema,
  name: z.string(),
  description: z.string().nullable(),
  /** Display URL for the logo (asset protocol) or null. */
  logoUrl: z.string().nullable(),
  websiteUrl: z.string().nullable(),
  repositoryUrl: z.string().nullable(),
  color: z.string().nullable(),
  status: projectStatusSchema,
  isFavorite: z.boolean(),
  /** Built-in project (General): cannot be deleted, renamed or archived. */
  isSystem: z.boolean(),
  /** Tags of the shared tag list (`tags:list`). */
  tagIds: z.array(idSchema),
  sortOrder: z.number().int(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  counts: z.object({
    notes: z.number().int().nonnegative(),
    folders: z.number().int().nonnegative()
  })
})
export type Project = z.infer<typeof projectSchema>

export const createProjectInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: optionalText(2000),
  websiteUrl: optionalUrl,
  repositoryUrl: optionalUrl,
  color: colorSchema,
  status: projectStatusSchema.default('active'),
  isFavorite: z.boolean().default(false)
})
export type CreateProjectInput = z.input<typeof createProjectInputSchema>

export const updateProjectInputSchema = z.object({
  id: idSchema,
  patch: z.object({
    name: z.string().trim().min(1).max(120).optional(),
    description: optionalText(2000),
    websiteUrl: optionalUrl,
    repositoryUrl: optionalUrl,
    color: colorSchema,
    status: projectStatusSchema.optional(),
    isFavorite: z.boolean().optional(),
    sortOrder: z.number().int().optional()
  })
})
export type UpdateProjectInput = z.input<typeof updateProjectInputSchema>

export const projectListQuerySchema = z
  .object({
    includeArchived: z.boolean().default(true)
  })
  .default({ includeArchived: true })
