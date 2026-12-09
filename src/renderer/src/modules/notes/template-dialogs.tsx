import { useEffect, useMemo, useState } from 'react'
import { LayoutTemplateIcon, Trash2Icon } from 'lucide-react'
import { toast } from 'sonner'
import type { Note } from '@shared/schemas/notes'
import type { NoteTemplate } from '@shared/schemas/templates'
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
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Spinner } from '@/components/ui/spinner'
import { useLocale, useT } from '@/i18n'
import { notely } from '@/lib/notely-api'
import { cn } from '@/lib/utils'

interface NewFromTemplateDialogProps {
  open: boolean
  projectId: string
  folderId: string | null
  onClose: () => void
  onCreated: (note: Note) => void
}

/** Picks a template (built-in or user), previews it and creates a note from it. */
export function NewFromTemplateDialog(props: NewFromTemplateDialogProps): React.JSX.Element {
  return (
    <Dialog open={props.open} onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent className="sm:max-w-3xl">
        {props.open && <TemplatePicker {...props} />}
      </DialogContent>
    </Dialog>
  )
}

function TemplatePicker({ projectId, folderId, onClose, onCreated }: NewFromTemplateDialogProps) {
  const t = useT()
  const locale = useLocale()
  const [templates, setTemplates] = useState<NoteTemplate[] | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [creating, setCreating] = useState(false)

  const load = useMemo(
    () => () =>
      notely.templates
        .list({ locale })
        .then((list) => {
          setTemplates(list)
          setSelectedId((current) =>
            current && list.some((item) => item.id === current) ? current : (list[0]?.id ?? null)
          )
        })
        .catch(() => setTemplates([])),
    [locale]
  )

  useEffect(() => {
    void load()
  }, [load])

  const selected = templates?.find((item) => item.id === selectedId) ?? null

  const create = async () => {
    if (!selected) return
    setCreating(true)
    try {
      const note = await notely.templates.apply({
        templateId: selected.id,
        projectId,
        folderId,
        title: title.trim() || selected.name,
        locale
      })
      toast.success(t('templates.created'))
      onCreated(note)
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('editor.saveFailed'))
    } finally {
      setCreating(false)
    }
  }

  const remove = async (template: NoteTemplate) => {
    try {
      await notely.templates.delete({ id: template.id })
      toast.success(t('templates.deleted'))
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('editor.saveFailed'))
    }
  }

  const group = (builtIn: boolean) => (templates ?? []).filter((item) => item.builtIn === builtIn)

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('templates.newTitle')}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <DialogDescription>{t('templates.newDescription')}</DialogDescription>
        {templates === null ? (
          <div className="flex h-72 items-center justify-center">
            <Spinner />
          </div>
        ) : (
          <div className="grid h-80 grid-cols-[14rem_1fr] gap-3">
            <ScrollArea className="rounded-lg border">
              <div className="flex flex-col gap-0.5 p-1.5">
                {[true, false].map((builtIn) =>
                  group(builtIn).length === 0 ? null : (
                    <div key={String(builtIn)} className="flex flex-col gap-0.5">
                      <p className="text-muted-foreground px-2 pt-2 pb-1 text-xs font-medium uppercase">
                        {builtIn ? t('templates.builtIn') : t('templates.mine')}
                      </p>
                      {group(builtIn).map((template) => (
                        <div
                          key={template.id}
                          className={cn(
                            'group flex items-center gap-1 rounded-md',
                            template.id === selectedId ? 'bg-accent' : 'hover:bg-accent/50'
                          )}
                        >
                          <button
                            type="button"
                            className="flex min-w-0 flex-1 flex-col items-start px-2 py-1.5 text-left"
                            onClick={() => setSelectedId(template.id)}
                          >
                            <span className="w-full truncate text-sm">{template.name}</span>
                            {template.description && (
                              <span className="text-muted-foreground w-full truncate text-xs">
                                {template.description}
                              </span>
                            )}
                          </button>
                          {!template.builtIn && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                              aria-label={t('templates.delete')}
                              onClick={() => void remove(template)}
                            >
                              <Trash2Icon className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )
                )}
              </div>
            </ScrollArea>
            <div className="flex min-h-0 flex-col gap-3">
              <Field>
                <FieldLabel htmlFor="template-note-title">{t('templates.noteTitle')}</FieldLabel>
                <Input
                  id="template-note-title"
                  autoFocus
                  placeholder={selected?.name ?? ''}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      void create()
                    }
                  }}
                />
              </Field>
              <ScrollArea className="bg-muted/40 min-h-0 flex-1 rounded-lg border">
                <pre className="p-3 font-mono text-xs whitespace-pre-wrap">
                  {selected?.content ?? ''}
                </pre>
              </ScrollArea>
              <p className="text-muted-foreground text-xs">{t('templates.variables')}</p>
            </div>
          </div>
        )}
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={creating}>
          {t('common.cancel')}
        </Button>
        <Button onClick={() => void create()} disabled={!selected || creating}>
          {creating ? <Spinner /> : <LayoutTemplateIcon />}
          {t('templates.create')}
        </Button>
      </DialogFooter>
    </>
  )
}

interface SaveTemplateDialogProps {
  source: { name: string; content: string } | null
  onClose: () => void
}

/** Saves the content of a note as a user template. */
export function SaveTemplateDialog({
  source,
  onClose
}: SaveTemplateDialogProps): React.JSX.Element {
  return (
    <Dialog open={source !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {source && <SaveTemplateForm key={source.name} source={source} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function SaveTemplateForm({
  source,
  onClose
}: {
  source: { name: string; content: string }
  onClose: () => void
}) {
  const t = useT()
  const [name, setName] = useState(source.name)
  const [saving, setSaving] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (name.trim().length === 0) return
    setSaving(true)
    try {
      await notely.templates.save({ name: name.trim(), content: source.content })
      toast.success(t('templates.saved'))
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('editor.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{t('templates.saveTitle')}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <DialogDescription>{t('templates.saveDescription')}</DialogDescription>
        <Field>
          <FieldLabel htmlFor="template-name">{t('templates.name')}</FieldLabel>
          <Input
            id="template-name"
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <FieldDescription>{t('templates.replaceHint')}</FieldDescription>
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={saving || name.trim().length === 0}>
          {saving && <Spinner />}
          {t('common.save')}
        </Button>
      </DialogFooter>
    </form>
  )
}
