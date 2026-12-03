import { z } from 'zod'
import { noteNameSchema, noteSchema } from './notes'
import { idSchema } from './projects'

export const quickNoteSchema = z.object({
  id: idSchema,
  content: z.string(),
  projectId: idSchema.nullable(),
  sortOrder: z.number().int(),
  createdAt: z.number().int(),
  updatedAt: z.number().int()
})
export type QuickNote = z.infer<typeof quickNoteSchema>

export const createQuickNoteInputSchema = z.object({
  content: z.string().max(20_000).default(''),
  projectId: idSchema.nullable().default(null)
})
export type CreateQuickNoteInput = z.input<typeof createQuickNoteInputSchema>

export const updateQuickNoteInputSchema = z.object({
  id: idSchema,
  patch: z.object({
    content: z.string().max(20_000).optional(),
    projectId: idSchema.nullable().optional()
  })
})
export type UpdateQuickNoteInput = z.input<typeof updateQuickNoteInputSchema>

export const transferQuickNoteToNoteInputSchema = z.object({
  id: idSchema,
  projectId: idSchema,
  /** Existing note to append to; when null a new note is created in the project. */
  noteId: idSchema.nullable().default(null),
  newNoteTitle: noteNameSchema.optional(),
  /** Remove the quick note from the scratchpad after transferring (default true). */
  removeAfterTransfer: z.boolean().default(true)
})
export type TransferQuickNoteToNoteInput = z.input<typeof transferQuickNoteToNoteInputSchema>

export const transferQuickNoteToNoteResultSchema = z.object({
  note: noteSchema,
  removed: z.boolean()
})
export type TransferQuickNoteToNoteResult = z.infer<typeof transferQuickNoteToNoteResultSchema>
