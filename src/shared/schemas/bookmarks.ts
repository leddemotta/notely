import { z } from 'zod'
import { idSchema } from './projects'

export const categorySchema = z.object({
  id: idSchema,
  name: z.string(),
  isDefault: z.boolean(),
  sortOrder: z.number().int(),
  bookmarkCount: z.number().int().nonnegative()
})
export type Category = z.infer<typeof categorySchema>

export const bookmarkSchema = z.object({
  id: idSchema,
  title: z.string(),
  url: z.string(),
  description: z.string().nullable(),
  /** Display URL for the cached favicon (asset protocol) or null. */
  faviconUrl: z.string().nullable(),
  categoryId: idSchema.nullable(),
  projectId: idSchema.nullable(),
  isFavorite: z.boolean(),
  /** Tags of the shared tag list (`tags:list`). */
  tagIds: z.array(idSchema),
  sortOrder: z.number().int(),
  createdAt: z.number().int(),
  updatedAt: z.number().int()
})
export type Bookmark = z.infer<typeof bookmarkSchema>

export const bookmarkUrlSchema = z.string().trim().min(1).max(2048)

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null))

export const createBookmarkInputSchema = z.object({
  url: bookmarkUrlSchema,
  /** When omitted the title is fetched from the page (or derived from the host). */
  title: optionalText(300),
  description: optionalText(2000),
  categoryId: idSchema.nullable().default(null),
  projectId: idSchema.nullable().default(null),
  isFavorite: z.boolean().default(false),
  /** Fetch title/description/favicon from the website (local network addresses are refused). */
  fetchMetadata: z.boolean().default(true),
  /** Create even if a bookmark with the same URL exists. */
  allowDuplicate: z.boolean().default(false)
})
export type CreateBookmarkInput = z.input<typeof createBookmarkInputSchema>

export const updateBookmarkInputSchema = z.object({
  id: idSchema,
  patch: z.object({
    url: bookmarkUrlSchema.optional(),
    title: z.string().trim().min(1).max(300).optional(),
    description: optionalText(2000),
    categoryId: idSchema.nullable().optional(),
    projectId: idSchema.nullable().optional(),
    isFavorite: z.boolean().optional()
  })
})
export type UpdateBookmarkInput = z.input<typeof updateBookmarkInputSchema>

export const bookmarkListQuerySchema = z
  .object({
    categoryId: idSchema.optional(),
    projectId: idSchema.optional(),
    favoritesOnly: z.boolean().default(false)
  })
  .default({ favoritesOnly: false })

export const metadataResultSchema = z.object({
  title: z.string().nullable(),
  description: z.string().nullable(),
  faviconFetched: z.boolean(),
  /** Human readable reason when something could not be fetched. */
  warning: z.string().nullable()
})
export type MetadataResult = z.infer<typeof metadataResultSchema>

export const duplicateCheckSchema = z.object({
  duplicate: bookmarkSchema.nullable()
})

export const createCategoryInputSchema = z.object({ name: z.string().trim().min(1).max(80) })
export const updateCategoryInputSchema = z.object({
  id: idSchema,
  patch: z.object({
    name: z.string().trim().min(1).max(80).optional(),
    sortOrder: z.number().int().optional()
  })
})

export const reorderBookmarksInputSchema = z.object({ orderedIds: z.array(idSchema).max(5000) })
