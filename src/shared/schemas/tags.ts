import { z } from 'zod'
import { idSchema } from './projects'

/** Where a tag can be put (vault entries keep their tag ids inside the encrypted record). */
export const TAG_TARGETS = ['task', 'project', 'bookmark', 'vault'] as const
export const tagTargetSchema = z.enum(TAG_TARGETS)
export type TagTarget = z.infer<typeof tagTargetSchema>

/** Named colours (mapped to theme-aware classes in the renderer); null is the neutral tag. */
export const TAG_COLORS = [
  'red',
  'orange',
  'amber',
  'green',
  'teal',
  'blue',
  'violet',
  'pink'
] as const
export const tagColorSchema = z.enum(TAG_COLORS)
export type TagColor = z.infer<typeof tagColorSchema>

export const MAX_TAGS_PER_ITEM = 20

const tagNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((value) => !/[\n\r\t]/.test(value), 'No line breaks')

export const tagSchema = z.object({
  id: idSchema,
  name: z.string(),
  color: tagColorSchema.nullable(),
  /** Tasks, projects and bookmarks using the tag (vault entries are not counted: encrypted). */
  usage: z.number().int().nonnegative(),
  createdAt: z.number().int()
})
export type Tag = z.infer<typeof tagSchema>

export const createTagInputSchema = z.object({
  name: tagNameSchema,
  color: tagColorSchema.nullable().default(null)
})
export type CreateTagInput = z.input<typeof createTagInputSchema>

export const updateTagInputSchema = z.object({
  id: idSchema,
  name: tagNameSchema.optional(),
  color: tagColorSchema.nullable().optional()
})
export type UpdateTagInput = z.input<typeof updateTagInputSchema>

export const tagIdsSchema = z.array(idSchema).max(MAX_TAGS_PER_ITEM)

export const setTagsInputSchema = z.object({
  target: z.enum(['task', 'project', 'bookmark']),
  id: idSchema,
  tagIds: tagIdsSchema
})
export type SetTagsInput = z.infer<typeof setTagsInputSchema>
