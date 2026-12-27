import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { MEDIA_RENAME_LIMITS, type MediaFile } from '@shared/schemas/media'
import {
  buildSequentialNames,
  fileExtension,
  isValidFileName,
  type SequenceNumberPosition
} from '@shared/utils/media'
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
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { useT } from '@/i18n'
import { notely } from '@/lib/notely-api'

/** A file that got a new name on disk. */
export interface MediaRename {
  file: MediaFile
  newName: string
}

interface MediaRenameDialogProps {
  open: boolean
  /** Files in the order they are shown; the sequence follows it. */
  files: MediaFile[]
  onClose: () => void
  /** Called after the main process renamed at least one file (the caller rescans). */
  onRenamed: (renames: MediaRename[]) => void
}

/** How many of the new names the preview lists. */
const PREVIEW_LINES = 6

/**
 * Batch rename: one base name for every selected file plus a sequence number (before or after
 * it), extensions kept. The actual renaming happens in the main process, which re-validates every
 * path and never overwrites an existing file.
 */
export function MediaRenameDialog({
  open,
  files,
  onClose,
  onRenamed
}: MediaRenameDialogProps): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        {open && <RenameForm files={files} onClose={onClose} onRenamed={onRenamed} />}
      </DialogContent>
    </Dialog>
  )
}

function RenameForm({
  files,
  onClose,
  onRenamed
}: Omit<MediaRenameDialogProps, 'open'>): React.JSX.Element {
  const t = useT()
  const single = files.length === 1
  const [baseName, setBaseName] = useState(() => (single ? stem(files[0].name) : ''))
  const [start, setStart] = useState('1')
  const [position, setPosition] = useState<SequenceNumberPosition>('suffix')
  const [submitting, setSubmitting] = useState(false)

  const startNumber = Number.parseInt(start, 10)
  const names = useMemo(
    () =>
      buildSequentialNames({
        baseName,
        fileNames: files.map((file) => file.name),
        start: Number.isFinite(startNumber) ? startNumber : 1,
        position
      }),
    [baseName, files, startNumber, position]
  )
  const trimmed = baseName.trim()
  const invalid = trimmed.length > 0 && !names.every(isValidFileName)
  const canSubmit =
    trimmed.length > 0 &&
    trimmed.length <= MEDIA_RENAME_LIMITS.maxBaseNameLength &&
    !invalid &&
    Number.isFinite(startNumber) &&
    startNumber >= 0 &&
    !submitting

  const positionItems = [
    { value: 'suffix', label: t('media.numberSuffix') },
    { value: 'prefix', label: t('media.numberPrefix') }
  ]

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!canSubmit) return
    setSubmitting(true)
    try {
      const items = files
        .map((file, index) => ({
          file,
          ref: { sourceId: file.sourceId, relativePath: file.relativePath },
          newName: names[index]
        }))
        // Files that already carry the right name are left alone.
        .filter((item) => item.newName !== item.file.name)
      if (items.length === 0) {
        onClose()
        return
      }
      const result = await notely.media.renameFiles({
        items: items.map(({ ref, newName }) => ({ ref, newName }))
      })
      if (result.renamed > 0) toast.success(t('media.renamed', { count: result.renamed }))
      if (result.failed.length > 0) {
        const exists = result.failed.filter((item) => item.reason === 'TARGET_EXISTS').length
        toast.error(
          exists === result.failed.length
            ? t('media.renameExists', { count: exists })
            : t('media.renameFailed', { count: result.failed.length })
        )
      }
      if (result.renamed > 0) {
        const failed = new Set(
          result.failed.map((item) => `${item.ref.sourceId}/${item.ref.relativePath}`)
        )
        onRenamed(
          items
            .filter((item) => !failed.has(`${item.ref.sourceId}/${item.ref.relativePath}`))
            .map(({ file, newName }) => ({ file, newName }))
        )
      }
      onClose()
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : t('media.actionFailed'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>
          {single
            ? t('media.renameFileTitle', { name: files[0].name })
            : t('media.bulkRenameTitle', { count: files.length })}
        </DialogTitle>
      </DialogHeader>
      <DialogBody>
        <DialogDescription>
          {single ? t('media.renameFileDescription') : t('media.bulkRenameDescription')}
        </DialogDescription>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="media-base-name">{t('media.baseName')}</FieldLabel>
            <Input
              id="media-base-name"
              autoFocus
              value={baseName}
              maxLength={MEDIA_RENAME_LIMITS.maxBaseNameLength}
              placeholder={t('media.baseNamePlaceholder')}
              aria-invalid={invalid}
              onChange={(event) => setBaseName(event.target.value)}
            />
            {invalid && (
              <FieldDescription className="text-destructive">
                {t('media.renameInvalidName')}
              </FieldDescription>
            )}
          </Field>
          {!single && (
            <div className="grid grid-cols-[7rem_1fr] gap-4">
              <Field>
                <FieldLabel htmlFor="media-start-number">{t('media.startNumber')}</FieldLabel>
                <Input
                  id="media-start-number"
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  value={start}
                  onChange={(event) => setStart(event.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel>{t('media.numberPosition')}</FieldLabel>
                <Select
                  items={positionItems}
                  value={position}
                  onValueChange={(value) => setPosition(value as SequenceNumberPosition)}
                >
                  <SelectTrigger className="w-full" aria-label={t('media.numberPosition')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {positionItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
          )}
          <Field>
            <FieldLabel>{t('media.preview')}</FieldLabel>
            <ol
              aria-label={t('media.preview')}
              className="bg-muted/50 text-muted-foreground flex flex-col gap-0.5 rounded-lg border px-3 py-2 font-mono text-xs"
            >
              {names.slice(0, PREVIEW_LINES).map((name, index) => (
                <li
                  key={`${files[index].sourceId}/${files[index].relativePath}`}
                  className="truncate"
                >
                  <span className="text-foreground">{trimmed ? name : files[index].name}</span>
                </li>
              ))}
              {names.length > PREVIEW_LINES && (
                <li>{t('media.previewMore', { count: names.length - PREVIEW_LINES })}</li>
              )}
            </ol>
          </Field>
        </FieldGroup>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={!canSubmit}>
          {submitting && <Spinner />}
          {single ? t('common.rename') : t('media.renameApply', { count: files.length })}
        </Button>
      </DialogFooter>
    </form>
  )
}

/** File name without its extension. */
function stem(name: string): string {
  const extension = fileExtension(name)
  return extension ? name.slice(0, -(extension.length + 1)) : name
}
