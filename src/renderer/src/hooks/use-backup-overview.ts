import { useCallback, useEffect, useState } from 'react'
import type { BackupOverview } from '@shared/schemas/backup'
import { notely } from '@/lib/notely-api'

/** Settings › Backup: create/restore full backups and list existing ones. */
export function useBackupOverview(): {
  overview: BackupOverview | null
  reload: () => Promise<void>
} {
  const [overview, setOverview] = useState<BackupOverview | null>(null)
  const reload = useCallback(
    () =>
      notely.backup
        .overview()
        .then(setOverview)
        .catch(() => setOverview({ directory: '', backups: [], restorePending: false })),
    []
  )
  useEffect(() => {
    void reload()
  }, [reload])
  return { overview, reload }
}
