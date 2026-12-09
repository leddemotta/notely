import { useState } from 'react'
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  FolderOpenIcon,
  RotateCcwIcon,
  TriangleAlertIcon
} from 'lucide-react'
import { toast } from 'sonner'
import type { BackupOverview } from '@shared/schemas/backup'
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { useLocale, useT } from '@/i18n'
import { formatBytes } from '@/lib/format'
import { notely } from '@/lib/notely-api'
import { useDatePattern } from '@/hooks/use-date-format'
import { formatDateTime } from '@/lib/format'

const fail = (fallback: string) => (error: unknown) =>
  toast.error(error instanceof Error ? error.message : fallback)

/** Asks for a restart after a change that only applies on the next start. */
function RestartDialog({
  open,
  title,
  description,
  onClose
}: {
  open: boolean
  title: string
  description: string
  onClose: () => void
}) {
  const t = useT()
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogBody>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogBody>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('system.later')}</AlertDialogCancel>
          <Button onClick={() => void notely.app.relaunch()}>{t('system.restartNow')}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** Settings › Storage: move the data directory (copy + pointer, applied after a restart). */
export function DataDirectoryButton(): React.JSX.Element {
  const t = useT()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [moved, setMoved] = useState<string | null>(null)

  const change = async () => {
    setConfirming(false)
    setBusy(true)
    try {
      const result = await notely.storage.changeDataDirectory()
      if (result) setMoved(result.root)
    } catch (error) {
      fail(t('settings.saveFailed'))(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button variant="outline" size="sm" disabled={busy} onClick={() => setConfirming(true)}>
        {busy && <Spinner />}
        {t('common.change')}
      </Button>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('storage.changeTitle')}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>{t('storage.changeDescription')}</AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <Button onClick={() => void change()}>{t('storage.chooseFolder')}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <RestartDialog
        open={moved !== null}
        title={t('storage.changedTitle')}
        description={t('storage.changedDescription', { path: moved ?? '' })}
        onClose={() => setMoved(null)}
      />
    </>
  )
}

export function BackupActions({
  overview,
  reload
}: {
  overview: BackupOverview | null
  reload: () => Promise<void>
}): React.JSX.Element {
  const t = useT()
  const locale = useLocale()
  const [creating, setCreating] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [confirmRestore, setConfirmRestore] = useState<string | null | undefined>(undefined)
  const [staged, setStaged] = useState(false)
  const datePattern = useDatePattern()

  const create = async () => {
    setCreating(true)
    try {
      const backup = await notely.backup.create()
      toast.success(t('backup.created', { name: backup.name }))
      await reload()
    } catch (error) {
      fail(t('backup.failed'))(error)
    } finally {
      setCreating(false)
    }
  }

  const restore = async (path: string | null) => {
    setConfirmRestore(undefined)
    setRestoring(true)
    try {
      const result = await notely.backup.restore(path ? { name: path } : {})
      if (result) {
        setStaged(true)
        await reload()
      }
    } catch (error) {
      fail(t('backup.restoreFailed'))(error)
    } finally {
      setRestoring(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {overview?.restorePending && (
        <div className="flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-xs">
          <TriangleAlertIcon className="size-3.5 shrink-0 text-amber-600" />
          <span className="flex-1">{t('backup.pendingNotice')}</span>
          <Button size="xs" onClick={() => void notely.app.relaunch()}>
            {t('system.restartNow')}
          </Button>
          <Button
            size="xs"
            variant="ghost"
            onClick={() =>
              void notely.backup
                .cancelRestore()
                .then(reload)
                .then(() => toast.success(t('backup.pendingCancelled')))
            }
          >
            {t('common.cancel')}
          </Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={creating} onClick={() => void create()}>
          {creating ? <Spinner /> : <ArchiveIcon />}
          {t('backup.create')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={restoring}
          onClick={() => setConfirmRestore(null)}
        >
          {restoring ? <Spinner /> : <ArchiveRestoreIcon />}
          {t('backup.restoreButton')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => void notely.backup.openFolder().catch(fail(t('common.linkFailed')))}
        >
          <FolderOpenIcon />
          {t('backup.openFolder')}
        </Button>
      </div>
      <div className="rounded-lg border">
        {overview === null ? (
          <div className="flex h-16 items-center justify-center">
            <Spinner />
          </div>
        ) : overview.backups.length === 0 ? (
          <p className="text-muted-foreground p-3 text-xs">{t('backup.none')}</p>
        ) : (
          <ul className="divide-y">
            {overview.backups.slice(0, 8).map((backup) => (
              <li key={backup.path} className="flex items-center gap-3 px-3 py-2 text-sm">
                <ArchiveIcon className="text-muted-foreground size-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="truncate">
                    {formatDateTime(backup.createdAt, locale, datePattern)}
                  </div>
                  <div className="text-muted-foreground truncate text-xs">{backup.name}</div>
                </div>
                {backup.automatic && <Badge variant="outline">{t('backup.auto')}</Badge>}
                <span className="text-muted-foreground w-20 text-right text-xs">
                  {formatBytes(backup.sizeBytes)}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  aria-label={t('backup.restoreThis')}
                  onClick={() => setConfirmRestore(backup.name)}
                >
                  <RotateCcwIcon className="size-3.5" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <AlertDialog
        open={confirmRestore !== undefined}
        onOpenChange={(open) => !open && setConfirmRestore(undefined)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('backup.restoreTitle')}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>{t('backup.restoreDescription')}</AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <Button variant="destructive" onClick={() => void restore(confirmRestore ?? null)}>
              {confirmRestore ? t('backup.restoreConfirm') : t('backup.chooseFile')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <RestartDialog
        open={staged}
        title={t('backup.stagedTitle')}
        description={t('backup.stagedDescription')}
        onClose={() => setStaged(false)}
      />
    </div>
  )
}

export function BackupLocationButtons({
  custom,
  onChanged
}: {
  custom: boolean
  onChanged: () => void
}): React.JSX.Element {
  const t = useT()
  return (
    <>
      {custom && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void notely.backup.resetLocation().then(onChanged)}
        >
          {t('backup.useDefault')}
        </Button>
      )}
      <Button
        variant="outline"
        size="sm"
        onClick={() =>
          void notely.backup
            .chooseLocation()
            .then((result) => {
              if (result) onChanged()
            })
            .catch(fail(t('settings.saveFailed')))
        }
      >
        {t('common.change')}
      </Button>
    </>
  )
}
