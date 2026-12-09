import { useState } from 'react'
import { FileTextIcon, RotateCcwIcon, Trash2Icon } from 'lucide-react'
import { toast } from 'sonner'
import type { Note } from '@shared/schemas/notes'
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
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useLocale, useT } from '@/i18n'
import { useNotesStore } from '@/stores/notes-store'
import { useDatePattern } from '@/hooks/use-date-format'
import { formatDateTime } from '@/lib/format'

interface DeletedNotesDialogProps {
  open: boolean
  onClose: () => void
}

export function DeletedNotesDialog({ open, onClose }: DeletedNotesDialogProps) {
  const t = useT()
  const locale = useLocale()
  const { deletedNotes, restoreNote, purgeNote } = useNotesStore()
  const [pendingPurge, setPendingPurge] = useState<Note | null>(null)
  const datePattern = useDatePattern()

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('notes.trash')}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription>{t('notes.purgeDescription')}</DialogDescription>
          {deletedNotes.length === 0 ? (
            <p className="text-muted-foreground py-4 text-sm">{t('notes.trashEmpty')}</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {deletedNotes.map((note) => (
                <li
                  key={note.id}
                  className="flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm"
                >
                  <FileTextIcon className="text-muted-foreground size-4 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{note.title}</div>
                    <div className="text-muted-foreground text-xs">
                      {note.deletedAt ? formatDateTime(note.deletedAt, locale, datePattern) : ''}
                    </div>
                  </div>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      void restoreNote(note.id)
                        .then(() => toast.success(t('notes.restored')))
                        .catch((error: unknown) =>
                          toast.error(
                            error instanceof Error ? error.message : t('editor.saveFailed')
                          )
                        )
                    }}
                  >
                    <RotateCcwIcon />
                    {t('notes.restore')}
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-destructive size-7"
                    aria-label={t('notes.purge')}
                    onClick={() => setPendingPurge(note)}
                  >
                    <Trash2Icon className="size-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </DialogBody>
      </DialogContent>
      <AlertDialog
        open={pendingPurge !== null}
        onOpenChange={(value) => !value && setPendingPurge(null)}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('notes.purgeTitle', { name: pendingPurge?.title ?? '' })}
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>{t('notes.purgeDescription')}</AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (pendingPurge) void purgeNote(pendingPurge.id)
              }}
            >
              {t('notes.purge')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  )
}
