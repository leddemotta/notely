import { useState } from 'react'
import { FileVideoIcon, LoaderCircleIcon } from 'lucide-react'
import { toast } from 'sonner'
import { parseWebVideo } from '@shared/utils/note-video'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { useT } from '@/i18n'
import { notely } from '@/lib/notely-api'

interface InsertVideoDialogProps {
  open: boolean
  projectId: string
  noteId: string
  onClose: () => void
  /** Inserts the chosen video: a path / `file:` URL to write, or a YouTube / Vimeo link. */
  onInsert: (src: string, title: string) => void
}

/**
 * Insert video: a file from the computer (copied into the project's assets, or left in place
 * when it is in a linked media folder) or a YouTube / Vimeo link.
 */
export function InsertVideoDialog({
  open,
  projectId,
  noteId,
  onClose,
  onInsert
}: InsertVideoDialogProps): React.JSX.Element {
  const t = useT()
  const [url, setUrl] = useState('')
  const [picking, setPicking] = useState(false)
  const trimmed = url.trim()
  const web = trimmed ? parseWebVideo(trimmed) : null

  const close = () => {
    setUrl('')
    onClose()
  }

  const pickFile = async () => {
    setPicking(true)
    try {
      const result = await notely.assets.pickVideo({ projectId, noteId })
      if (result.cancelled) return
      onInsert(result.markdownPath, result.title)
      if (result.linked) toast.success(t('editor.videoLinked'))
      close()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('editor.videoFailed'))
    } finally {
      setPicking(false)
    }
  }

  const insertLink = (event: React.FormEvent) => {
    event.preventDefault()
    if (!web) return
    onInsert(web.watchUrl, '')
    close()
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={insertLink} className="flex flex-col">
          <DialogHeader>
            <DialogTitle>{t('editor.videoTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <DialogDescription>{t('editor.videoDescription')}</DialogDescription>
            <Button
              type="button"
              variant="outline"
              className="justify-start"
              disabled={picking}
              onClick={() => void pickFile()}
            >
              {picking ? <LoaderCircleIcon className="animate-spin" /> : <FileVideoIcon />}
              {t('editor.videoPickFile')}
            </Button>
            <p className="text-muted-foreground text-xs">{t('editor.videoFileHint')}</p>
            <Separator />
            <Field>
              <FieldLabel htmlFor="insert-video-url">{t('editor.videoUrlLabel')}</FieldLabel>
              <Input
                id="insert-video-url"
                placeholder="https://www.youtube.com/watch?v=…"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                aria-invalid={trimmed.length > 0 && !web}
              />
              {trimmed.length > 0 && !web ? (
                <p className="text-destructive text-xs">{t('editor.videoUrlInvalid')}</p>
              ) : (
                <p className="text-muted-foreground text-xs">{t('editor.videoUrlHint')}</p>
              )}
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={!web}>
              {t('editor.videoInsertLink')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
