import { z } from 'zod'
import { idSchema } from './projects'
import { noteSchema } from './notes'

export const IMPORT_FORMATS = ['md', 'txt', 'html', 'docx'] as const
export const EXPORT_FORMATS = ['md', 'txt', 'html', 'docx', 'pdf'] as const
export type ImportFormat = (typeof IMPORT_FORMATS)[number]
export type ExportFormat = (typeof EXPORT_FORMATS)[number]

export const conversionStatusSchema = z.object({
  pandocAvailable: z.boolean(),
  pandocVersion: z.string().nullable(),
  pandocPath: z.string().nullable(),
  /** Formats usable right now (md/txt never need Pandoc). */
  importFormats: z.array(z.enum(IMPORT_FORMATS)),
  exportFormats: z.array(z.enum(EXPORT_FORMATS))
})
export type ConversionStatus = z.infer<typeof conversionStatusSchema>

export const importDocumentInputSchema = z.object({
  projectId: idSchema,
  folderId: idSchema.nullable().default(null)
})

export const importDocumentResultSchema = z.object({
  /** Null when the user cancelled the file dialog. */
  notes: z.array(noteSchema),
  warnings: z.array(
    z.object({
      file: z.string(),
      message: z.string()
    })
  ),
  cancelled: z.boolean()
})
export type ImportDocumentResult = z.infer<typeof importDocumentResultSchema>

export const exportDocumentInputSchema = z.object({
  noteId: idSchema,
  format: z.enum(EXPORT_FORMATS),
  /** Current editor content; when omitted the file on disk is exported. */
  content: z
    .string()
    .max(8 * 1024 * 1024)
    .optional()
})

export const exportDocumentResultSchema = z.object({
  cancelled: z.boolean(),
  outputPath: z.string().nullable(),
  warnings: z.array(z.string())
})
export type ExportDocumentResult = z.infer<typeof exportDocumentResultSchema>

export const saveAssetInputSchema = z.object({
  projectId: idSchema,
  noteId: idSchema,
  fileName: z.string().min(1).max(255),
  mimeType: z.string().max(100),
  /** Base64-encoded bytes. */
  dataBase64: z.string().max(40 * 1024 * 1024)
})

export const saveAssetResultSchema = z.object({
  /** Path to write into the Markdown (relative to the note's directory). */
  markdownPath: z.string(),
  /** URL the renderer can display (asset protocol). */
  displayUrl: z.string()
})

/** A video placed in a note (copied into `assets/`, or left in a linked media folder). */
export const noteVideoAssetSchema = z.object({
  /** What to write in the Markdown: a path relative to the note, or a `file:` URL when linked. */
  markdownPath: z.string(),
  /** URL the player loads now (asset protocol). */
  displayUrl: z.string(),
  /** Default title: the file name without its extension. */
  title: z.string(),
  /** True when the file stays in a linked media folder instead of being copied. */
  linked: z.boolean()
})
export type NoteVideoAsset = z.infer<typeof noteVideoAssetSchema>

export const pickVideoInputSchema = z.object({ projectId: idSchema, noteId: idSchema })
export const pickVideoResultSchema = z.discriminatedUnion('cancelled', [
  z.object({ cancelled: z.literal(true) }),
  noteVideoAssetSchema.extend({ cancelled: z.literal(false) })
])

export const importVideoInputSchema = z.object({
  projectId: idSchema,
  noteId: idSchema,
  /** Absolute path of a video file dropped on the editor. */
  path: z.string().min(1).max(4096)
})

export const resolveAssetInputSchema = z.object({
  projectId: idSchema,
  noteId: idSchema,
  /** URL as written in the Markdown (relative path or absolute URL). */
  src: z.string().max(4096)
})
