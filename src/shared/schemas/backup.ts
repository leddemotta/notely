import { z } from 'zod'

export const backupInfoSchema = z.object({
  name: z.string(),
  path: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  createdAt: z.number().int(),
  automatic: z.boolean()
})
export type BackupInfo = z.infer<typeof backupInfoSchema>

export const backupOverviewSchema = z.object({
  directory: z.string(),
  backups: z.array(backupInfoSchema),
  restorePending: z.boolean()
})
export type BackupOverview = z.infer<typeof backupOverviewSchema>
