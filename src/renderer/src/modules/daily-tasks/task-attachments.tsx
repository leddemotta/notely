import { useCallback, useEffect, useState } from 'react'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
  ImagePlusIcon,
  XIcon
} from 'lucide-react'
import { toast } from 'sonner'
import {
  MAX_TASK_ATTACHMENTS,
  TASK_ATTACHMENT_MIME_TYPES,
  type TaskAttachment,
  type TaskAttachmentMimeType
} from '@shared/schemas/tasks'
import { LIMITS } from '@shared/constants/storage'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useT } from '@/i18n'
import { formatBytes } from '@/lib/format'
import { notely } from '@/lib/notely-api'
import { cn } from '@/lib/utils'

const isSupportedImage = (file: File): file is File & { type: TaskAttachmentMimeType } =>
  file.type in TASK_ATTACHMENT_MIME_TYPES

async function toBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let binary = ''
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000))
  }
  return btoa(binary)
}

/** Image files of a paste or drop. */
function imageFiles(data: DataTransfer | null): File[] {
  if (!data) return []
  return Array.from(data.files).filter((file) => file.type.startsWith('image/'))
}

interface TaskAttachmentsProps {
  taskId: string
  /** Edit mode: add (button, paste, drop) and remove. View mode only shows them. */
  editable?: boolean
  /** Called after an image is added or removed (the board refreshes its counters). */
  onChanged?: () => void
  className?: string
}

/**
 * Images attached to a task. Changes are saved right away (not with the form's Save button).
 * While editable, an image pasted anywhere in the window (Ctrl+V) or dropped on the area is
 * attached.
 */
export function TaskAttachments({
  taskId,
  editable = false,
  onChanged,
  className
}: TaskAttachmentsProps): React.JSX.Element | null {
  const t = useT()
  const [items, setItems] = useState<TaskAttachment[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [viewing, setViewing] = useState<number | null>(null)

  const reload = useCallback(
    () =>
      notely.tasks
        .attachments({ taskId })
        .catch(() => [])
        .then((next) => setItems(next)),
    [taskId]
  )

  useEffect(() => {
    let cancelled = false
    notely.tasks
      .attachments({ taskId })
      .catch(() => [])
      .then((next) => {
        if (!cancelled) setItems(next)
      })
    return () => {
      cancelled = true
    }
  }, [taskId])

  const fail = useCallback(
    (error: unknown) =>
      toast.error(error instanceof Error ? error.message : t('attachments.addFailed')),
    [t]
  )

  const upload = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return
      const supported = files.filter(isSupportedImage)
      if (supported.length < files.length) toast.warning(t('attachments.unsupported'))
      const fitting = supported.filter((file) => file.size <= LIMITS.assetBytes)
      if (fitting.length < supported.length) toast.warning(t('attachments.tooLarge'))
      if (fitting.length === 0) return
      setBusy(true)
      try {
        for (const file of fitting) {
          await notely.tasks.addAttachment({
            taskId,
            name: file.name || `image${TASK_ATTACHMENT_MIME_TYPES[file.type]}`,
            mimeType: file.type,
            dataBase64: await toBase64(file)
          })
        }
        await reload()
        onChanged?.()
      } catch (error) {
        fail(error)
        await reload()
      } finally {
        setBusy(false)
      }
    },
    [taskId, reload, onChanged, fail, t]
  )

  useEffect(() => {
    if (!editable) return
    const onPaste = (event: ClipboardEvent) => {
      const files = imageFiles(event.clipboardData)
      if (files.length === 0) return
      event.preventDefault()
      void upload(files)
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [editable, upload])

  const pick = async () => {
    setBusy(true)
    try {
      const added = await notely.tasks.pickAttachments({ taskId })
      if (added.length > 0) {
        await reload()
        onChanged?.()
      }
    } catch (error) {
      fail(error)
    } finally {
      setBusy(false)
    }
  }

  const remove = async (attachment: TaskAttachment) => {
    try {
      await notely.tasks.removeAttachment({ id: attachment.id })
      await reload()
      onChanged?.()
    } catch (error) {
      fail(error)
    }
  }

  if (items === null) return null
  if (!editable && items.length === 0) return null
  const full = items.length >= MAX_TASK_ATTACHMENTS

  return (
    <div
      data-slot="task-attachments"
      className={cn(
        'flex flex-col gap-2 rounded-xl transition-colors',
        editable && 'border border-dashed p-2',
        dragging && 'border-primary bg-primary/5',
        className
      )}
      onDragOver={
        editable
          ? (event) => {
              if (!Array.from(event.dataTransfer.types).includes('Files')) return
              event.preventDefault()
              setDragging(true)
            }
          : undefined
      }
      onDragLeave={editable ? () => setDragging(false) : undefined}
      onDrop={
        editable
          ? (event) => {
              event.preventDefault()
              setDragging(false)
              void upload(imageFiles(event.dataTransfer))
            }
          : undefined
      }
    >
      {items.length > 0 && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2">
          {items.map((item, index) => (
            <li key={item.id} className="group relative">
              <button
                type="button"
                onClick={() => setViewing(index)}
                className="bg-muted/60 focus-visible:ring-ring/50 block aspect-square w-full overflow-hidden rounded-lg border outline-none focus-visible:ring-2"
                aria-label={t('attachments.view', { name: item.name })}
                title={item.name}
              >
                <img src={item.url} alt="" className="size-full object-cover" loading="lazy" />
              </button>
              {editable && (
                <Button
                  type="button"
                  variant="secondary"
                  size="icon-xs"
                  className="absolute top-1 right-1 rounded-full opacity-0 shadow-xs transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                  aria-label={t('attachments.remove', { name: item.name })}
                  onClick={() => void remove(item)}
                >
                  <XIcon />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {editable && (
        <div className="text-muted-foreground flex items-center gap-2 text-xs">
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => void pick()}
            disabled={busy || full}
          >
            {busy ? <Spinner className="size-3" /> : <ImagePlusIcon />}
            {t('attachments.add')}
          </Button>
          <span>{full ? t('attachments.full') : t('attachments.hint')}</span>
        </div>
      )}
      <AttachmentLightbox items={items} index={viewing} onIndexChange={setViewing} />
    </div>
  )
}

function AttachmentLightbox({
  items,
  index,
  onIndexChange
}: {
  items: TaskAttachment[]
  index: number | null
  onIndexChange: (index: number | null) => void
}): React.JSX.Element {
  const t = useT()
  const item = index !== null ? (items[index] ?? null) : null

  useEffect(() => {
    if (index === null) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft' && index > 0) onIndexChange(index - 1)
      else if (event.key === 'ArrowRight' && index < items.length - 1) onIndexChange(index + 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index, items.length, onIndexChange])

  const nav = (label: string, icon: React.ReactNode, onClick: () => void, disabled: boolean) => (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
          />
        }
      >
        {icon}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )

  return (
    <Dialog open={item !== null} onOpenChange={(open) => !open && onIndexChange(null)}>
      <DialogContent className="h-[calc(100dvh-2rem)] sm:max-w-[min(64rem,calc(100%-2rem))]">
        {item && index !== null && (
          <>
            <DialogHeader className="flex-row items-center gap-3">
              <div className="min-w-0 flex-1">
                <DialogTitle className="truncate text-base">{item.name}</DialogTitle>
                <p className="text-muted-foreground text-xs">
                  {formatBytes(item.sizeBytes)}
                  {items.length > 1 && (
                    <span className="ml-2 tabular-nums">
                      {t('media.viewerPosition', { current: index + 1, total: items.length })}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                {nav(
                  t('media.viewerPrevious'),
                  <ChevronLeftIcon />,
                  () => onIndexChange(index - 1),
                  index === 0
                )}
                {nav(
                  t('media.viewerNext'),
                  <ChevronRightIcon />,
                  () => onIndexChange(index + 1),
                  index === items.length - 1
                )}
                {nav(
                  t('media.openFile'),
                  <ExternalLinkIcon />,
                  () =>
                    void notely.tasks
                      .openAttachment({ id: item.id })
                      .catch(() => toast.error(t('attachments.openFailed'))),
                  false
                )}
              </div>
            </DialogHeader>
            <div className="bg-muted/40 flex min-h-0 flex-1 items-center justify-center p-4">
              <img
                src={item.url}
                alt={item.name}
                className="max-h-full max-w-full object-contain"
              />
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
