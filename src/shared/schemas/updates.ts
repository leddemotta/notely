import { z } from 'zod'

export const UPDATE_STATUSES = [
  /** Development build or platform without an update feed. */
  'unsupported',
  'idle',
  'checking',
  'available',
  'not-available',
  'downloading',
  'downloaded',
  'error'
] as const

export const updateStateSchema = z.object({
  status: z.enum(UPDATE_STATUSES),
  currentVersion: z.string(),
  availableVersion: z.string().nullable(),
  /** Release notes as plain text (HTML from the release page is stripped). */
  releaseNotes: z.string().nullable(),
  releaseDate: z.string().nullable(),
  /** Download progress from 0 to 100 while `downloading`. */
  progress: z.number().min(0).max(100).nullable(),
  error: z.string().nullable(),
  lastCheckedAt: z.number().int().nullable()
})
export type UpdateState = z.infer<typeof updateStateSchema>
