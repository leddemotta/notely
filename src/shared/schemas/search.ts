import { z } from 'zod'
import { idSchema } from './projects'

export const globalSearchInputSchema = z.object({
  query: z.string().trim().min(1).max(200),
  /** Maximum hits per section. */
  limit: z.number().int().min(1).max(50).default(6)
})
export type GlobalSearchInput = z.input<typeof globalSearchInputSchema>

/**
 * Results of the global search. The encrypted vault is never searched: API keys and passwords are
 * not indexed anywhere.
 */
export const globalSearchResultSchema = z.object({
  notes: z.array(
    z.object({
      id: idSchema,
      projectId: idSchema,
      projectName: z.string(),
      title: z.string(),
      /** Excerpt with matches wrapped in `[[` and `]]`. */
      snippet: z.string()
    })
  ),
  projects: z.array(
    z.object({
      id: idSchema,
      name: z.string(),
      description: z.string().nullable(),
      status: z.string()
    })
  ),
  tasks: z.array(
    z.object({
      id: idSchema,
      title: z.string(),
      scheduledDate: z.string(),
      status: z.string(),
      projectId: idSchema.nullable()
    })
  ),
  bookmarks: z.array(
    z.object({
      id: idSchema,
      title: z.string(),
      url: z.string()
    })
  )
})
export type GlobalSearchResult = z.infer<typeof globalSearchResultSchema>
