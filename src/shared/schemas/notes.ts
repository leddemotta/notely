import { z } from 'zod'
import { LIMITS } from '../constants/storage'
import { idSchema } from './projects'

export const folderSchema = z.object({
  id: idSchema,
  projectId: idSchema,
  parentId: idSchema.nullable(),
  name: z.string(),
  /** Directory path relative to the project `notes/` directory, using `/` separators. */
  path: z.string(),
  sortOrder: z.number().int(),
  createdAt: z.number().int(),
  updatedAt: z.number().int()
})
export type Folder = z.infer<typeof folderSchema>

export const noteSchema = z.object({
  id: idSchema,
  projectId: idSchema,
  folderId: idSchema.nullable(),
  title: z.string(),
  /** Markdown file path relative to the project `notes/` directory, using `/` separators. */
  filePath: z.string(),
  contentHash: z.string().nullable(),
  isFavorite: z.boolean(),
  isPinned: z.boolean(),
  sortOrder: z.number().int(),
  deletedAt: z.number().int().nullable(),
  createdAt: z.number().int(),
  updatedAt: z.number().int()
})
export type Note = z.infer<typeof noteSchema>

export const noteNameSchema = z.string().trim().min(1).max(200)

export const createFolderInputSchema = z.object({
  projectId: idSchema,
  parentId: idSchema.nullable().default(null),
  name: noteNameSchema
})

export const renameFolderInputSchema = z.object({ id: idSchema, name: noteNameSchema })

/** Moves a folder under another one, or to the top level with `parentId` null. */
export const moveFolderInputSchema = z.object({ id: idSchema, parentId: idSchema.nullable() })

export const createNoteInputSchema = z.object({
  projectId: idSchema,
  folderId: idSchema.nullable().default(null),
  title: noteNameSchema.default('Untitled'),
  content: z.string().max(LIMITS.noteContentBytes).default('')
})

export const updateNoteInputSchema = z.object({
  id: idSchema,
  patch: z.object({
    title: noteNameSchema.optional(),
    folderId: idSchema.nullable().optional(),
    isFavorite: z.boolean().optional(),
    isPinned: z.boolean().optional()
  })
})

export const reorderNotesInputSchema = z.object({
  projectId: idSchema,
  orderedIds: z.array(idSchema).max(10_000)
})

export const noteContentSchema = z.object({
  id: idSchema,
  content: z.string(),
  /** SHA-256 of the content as read from disk. Send it back with `notes:save`. */
  hash: z.string(),
  modifiedAt: z.number().int(),
  sizeBytes: z.number().int().nonnegative()
})
export type NoteContent = z.infer<typeof noteContentSchema>

export const SAVE_REASONS = ['autosave', 'manual', 'restore'] as const

export const saveNoteInputSchema = z.object({
  id: idSchema,
  content: z.string().max(LIMITS.noteContentBytes),
  /** Hash the editor last loaded/saved; a mismatch means the file changed externally. */
  baseHash: z.string().nullable(),
  reason: z.enum(SAVE_REASONS).default('autosave'),
  /** When true the save overwrites an externally modified file. */
  force: z.boolean().default(false)
})

export const saveNoteResultSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('saved'),
    hash: z.string(),
    modifiedAt: z.number().int(),
    versionCreated: z.boolean()
  }),
  z.object({
    status: z.literal('conflict'),
    /** Hash and content currently on disk so the UI can offer reload / overwrite. */
    diskHash: z.string(),
    diskContent: z.string()
  })
])
export type SaveNoteResult = z.infer<typeof saveNoteResultSchema>

export const noteSearchInputSchema = z.object({
  projectId: idSchema,
  query: z.string().trim().min(1).max(200),
  limit: z.number().int().min(1).max(200).default(50)
})

export const noteSearchHitSchema = z.object({
  noteId: idSchema,
  title: z.string(),
  /** Short excerpt with the match highlighted using `[[` and `]]` markers. */
  snippet: z.string(),
  matchedIn: z.enum(['title', 'content'])
})
export type NoteSearchHit = z.infer<typeof noteSearchHitSchema>

export const noteVersionSchema = z.object({
  id: idSchema,
  noteId: idSchema,
  sizeBytes: z.number().int().nonnegative(),
  contentHash: z.string(),
  reason: z.enum(['autosave', 'manual', 'import', 'restore', 'external']),
  createdAt: z.number().int()
})
export type NoteVersion = z.infer<typeof noteVersionSchema>

export const noteVersionContentSchema = z.object({
  id: idSchema,
  content: z.string(),
  createdAt: z.number().int()
})

export const externalChangeEventSchema = z.object({
  projectId: idSchema,
  noteId: idSchema,
  kind: z.enum(['modified', 'deleted'])
})
export type ExternalChangeEvent = z.infer<typeof externalChangeEventSchema>

/** A note together with its folder path, used by the tree in the renderer. */
export const noteTreeSchema = z.object({
  folders: z.array(folderSchema),
  notes: z.array(noteSchema)
})
export type NoteTree = z.infer<typeof noteTreeSchema>
