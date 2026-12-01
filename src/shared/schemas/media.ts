import { z } from 'zod'
import { idSchema } from './projects'
import { MEDIA_GROUPS } from '../utils/media'

export const mediaSourceKindSchema = z.enum(['folder', 'file'])
export type MediaSourceKind = z.infer<typeof mediaSourceKindSchema>

export const mediaGroupSchema = z.enum(MEDIA_GROUPS)

/** Hard limits of one scan so a huge folder cannot stall the main process. */
export const MEDIA_SCAN_LIMITS = {
  maxFiles: 5000,
  maxDepth: 12
} as const

export const mediaSourceSchema = z.object({
  id: idSchema,
  projectId: idSchema,
  /** Absolute local path of the folder or file. */
  path: z.string(),
  /** Display name: the label when set, otherwise the folder/file name. */
  name: z.string(),
  label: z.string().nullable(),
  kind: mediaSourceKindSchema,
  recursive: z.boolean(),
  /** False when the path no longer exists (drive unplugged, folder moved). */
  exists: z.boolean(),
  sortOrder: z.number().int(),
  createdAt: z.number().int(),
  updatedAt: z.number().int()
})
export type MediaSource = z.infer<typeof mediaSourceSchema>

export const mediaFileSchema = z.object({
  sourceId: idSchema,
  /** Path relative to the source folder, with `/` separators. Empty for a file source. */
  relativePath: z.string(),
  name: z.string(),
  extension: z.string(),
  group: mediaGroupSchema,
  sizeBytes: z.number().nonnegative(),
  modifiedAt: z.number().int(),
  /** Whether the renderer may request a thumbnail through the asset protocol. */
  thumbnail: z.boolean()
})
export type MediaFile = z.infer<typeof mediaFileSchema>

export const mediaScanResultSchema = z.object({
  sources: z.array(mediaSourceSchema),
  files: z.array(mediaFileSchema),
  /** True when `MEDIA_SCAN_LIMITS.maxFiles` was reached and some files were left out. */
  truncated: z.boolean(),
  scannedAt: z.number().int()
})
export type MediaScanResult = z.infer<typeof mediaScanResultSchema>

export const addMediaSourceInputSchema = z.object({
  projectId: idSchema,
  kind: mediaSourceKindSchema
})
export type AddMediaSourceInput = z.infer<typeof addMediaSourceInputSchema>

export const updateMediaSourceInputSchema = z.object({
  id: idSchema,
  patch: z.object({
    label: z
      .string()
      .trim()
      .max(120)
      .nullable()
      .optional()
      .transform((value) =>
        value === undefined ? undefined : value && value.length > 0 ? value : null
      ),
    recursive: z.boolean().optional()
  })
})
export type UpdateMediaSourceInput = z.input<typeof updateMediaSourceInputSchema>

/** Identifies one scanned file; the main process resolves and re-validates the real path. */
export const mediaFileRefSchema = z.object({
  sourceId: idSchema,
  relativePath: z.string().max(4096)
})
export type MediaFileRef = z.infer<typeof mediaFileRefSchema>
