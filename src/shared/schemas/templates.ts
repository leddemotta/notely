import { z } from 'zod'
import { idSchema } from './projects'
import { noteNameSchema } from './notes'
import { localeSchema } from './settings'

export const templateSchema = z.object({
  /** `builtin:<key>` or `user:<file name>`. */
  id: z.string().min(1).max(300),
  name: z.string(),
  description: z.string(),
  builtIn: z.boolean(),
  content: z.string()
})
export type NoteTemplate = z.infer<typeof templateSchema>

export const templateListInputSchema = z.object({ locale: localeSchema.default('en') })

export const saveTemplateInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  content: z.string().max(1024 * 1024)
})

export const applyTemplateInputSchema = z.object({
  templateId: z.string().min(1).max(300),
  projectId: idSchema,
  folderId: idSchema.nullable().default(null),
  title: noteNameSchema,
  locale: localeSchema.default('en')
})
export type ApplyTemplateInput = z.input<typeof applyTemplateInputSchema>

/** Placeholders replaced when a note is created from a template. */
export const TEMPLATE_VARIABLES = ['title', 'project', 'date', 'time', 'datetime'] as const
