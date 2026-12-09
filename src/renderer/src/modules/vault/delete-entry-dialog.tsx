import { toast } from 'sonner'
import type { VaultEntrySummary } from '@shared/schemas/vault'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogBody,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog'
import { useT } from '@/i18n'
import { notely } from '@/lib/notely-api'

export function DeleteEntryDialog({
  entry,
  onClose,
  onDeleted
}: {
  entry: VaultEntrySummary | null
  onClose: () => void
  onDeleted: () => void
}): React.JSX.Element {
  const t = useT()
  return (
    <AlertDialog open={entry !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>{t('vault.deleteTitle')}</AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogBody>
          <AlertDialogDescription>
            {t('vault.deleteDescription', { name: entry?.name ?? '' })}
          </AlertDialogDescription>
        </AlertDialogBody>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => {
              if (!entry) return
              void notely.vault
                .delete({ id: entry.id })
                .then(() => {
                  toast.success(t('vault.entryDeleted'))
                  onDeleted()
                })
                .catch((error: unknown) =>
                  toast.error(error instanceof Error ? error.message : t('settings.saveFailed'))
                )
              onClose()
            }}
          >
            {t('common.delete')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
