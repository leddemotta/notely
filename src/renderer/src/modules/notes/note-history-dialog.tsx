import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { NoteVersion } from '@shared/schemas/notes'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import { useLocale, useT } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { formatBytes } from '@/lib/format'
import { notely } from '@/lib/notely-api'
import { cn } from '@/lib/utils'
import { useDatePattern } from '@/hooks/use-date-format'
import { formatDateTime } from '@/lib/format'

interface NoteHistoryDialogProps {
  noteId: string | null
  onClose: () => void
  onRestored: () => void
}

export function NoteHistoryDialog({ noteId, onClose, onRestored }: NoteHistoryDialogProps) {
  const t = useT()
  return (
    <Dialog open={noteId !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t('notes.history')}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription>{t('notes.historyEmpty')}</DialogDescription>
          {noteId && (
            <HistoryContent
              key={noteId}
              noteId={noteId}
              onClose={onClose}
              onRestored={onRestored}
            />
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}

function HistoryContent({
  noteId,
  onClose,
  onRestored
}: {
  noteId: string
  onClose: () => void
  onRestored: () => void
}) {
  const t = useT()
  const locale = useLocale()
  const [versions, setVersions] = useState<NoteVersion[] | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [content, setContent] = useState<{ id: string; text: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    void notely.notes
      .versions({ id: noteId })
      .then((list) => {
        if (cancelled) return
        setVersions(list)
        if (list[0]) setSelected(list[0].id)
      })
      .catch(() => !cancelled && setVersions([]))
    return () => {
      cancelled = true
    }
  }, [noteId])

  useEffect(() => {
    if (!selected) return
    let cancelled = false
    void notely.notes
      .readVersion({ id: selected })
      .then((version) => !cancelled && setContent({ id: selected, text: version.content }))
      .catch(() => !cancelled && setContent({ id: selected, text: '' }))
    return () => {
      cancelled = true
    }
  }, [selected])

  const restore = async () => {
    if (!selected) return
    try {
      await notely.notes.restoreVersion({ id: selected })
      toast.success(t('notes.restoredVersion'))
      onRestored()
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('editor.saveFailed'))
    }
  }

  const datePattern = useDatePattern()
  const currentText = content && content.id === selected ? content.text : null

  if (versions === null) {
    return (
      <div className="flex justify-center py-8">
        <Spinner />
      </div>
    )
  }
  if (versions.length === 0) return null

  return (
    <div className="grid h-[60vh] grid-cols-[14rem_1fr] gap-3">
      <ul className="flex flex-col gap-0.5 overflow-y-auto rounded-md border p-1">
        {versions.map((version) => (
          <li key={version.id}>
            <button
              type="button"
              onClick={() => setSelected(version.id)}
              className={cn(
                'hover:bg-accent/60 flex w-full flex-col items-start gap-0.5 rounded-md px-2 py-1.5 text-left text-xs',
                selected === version.id && 'bg-accent'
              )}
            >
              <span className="font-medium">
                {formatDateTime(version.createdAt, locale, datePattern)}
              </span>
              <span className="text-muted-foreground flex items-center gap-1">
                <Badge variant="outline" className="text-[10px]">
                  {t(`notes.versionReason.${version.reason}` as MessageKey)}
                </Badge>
                {formatBytes(version.sizeBytes)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex min-h-0 flex-col gap-2">
        <pre className="bg-muted/40 min-h-0 flex-1 overflow-auto rounded-md border p-3 font-mono text-xs whitespace-pre-wrap select-text">
          {currentText ?? '…'}
        </pre>
        <div className="flex justify-end">
          <Button
            size="sm"
            disabled={!selected || currentText === null}
            onClick={() => void restore()}
          >
            {t('notes.restoreVersion')}
          </Button>
        </div>
      </div>
    </div>
  )
}
