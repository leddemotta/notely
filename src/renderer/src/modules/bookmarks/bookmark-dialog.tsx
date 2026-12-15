import { useEffect, useState } from 'react'
import { LoaderCircleIcon } from 'lucide-react'
import { toast } from 'sonner'
import type { Bookmark, Category } from '@shared/schemas/bookmarks'
import type { Project } from '@shared/schemas/projects'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
import { TagPicker } from '@/components/shared/tags'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useT } from '@/i18n'
import { notely } from '@/lib/notely-api'
import { useBookmarksStore } from '@/stores/bookmarks-store'

interface BookmarkDialogProps {
  open: boolean
  /** Existing bookmark to edit; null creates a new one. */
  bookmark: Bookmark | null
  categories: Category[]
  projects: Project[]
  defaultProjectId?: string | null
  onClose: () => void
}

export function BookmarkDialog(props: BookmarkDialogProps): React.JSX.Element {
  return (
    <Dialog open={props.open} onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent className="sm:max-w-lg">
        {props.open && <BookmarkForm key={props.bookmark?.id ?? 'new'} {...props} />}
      </DialogContent>
    </Dialog>
  )
}

const NONE = 'none'

function BookmarkForm({
  bookmark,
  categories,
  projects,
  defaultProjectId,
  onClose
}: BookmarkDialogProps) {
  const t = useT()
  const create = useBookmarksStore((state) => state.create)
  const update = useBookmarksStore((state) => state.update)
  const setTags = useBookmarksStore((state) => state.setTags)
  const [tagIds, setTagIds] = useState<string[]>(bookmark?.tagIds ?? [])
  const [url, setUrl] = useState(bookmark?.url ?? '')
  const [title, setTitle] = useState(bookmark?.title ?? '')
  const [description, setDescription] = useState(bookmark?.description ?? '')
  const [categoryId, setCategoryId] = useState(bookmark?.categoryId ?? NONE)
  const [projectId, setProjectId] = useState(bookmark?.projectId ?? defaultProjectId ?? NONE)
  const [isFavorite, setIsFavorite] = useState(bookmark?.isFavorite ?? false)
  const [fetchMetadata, setFetchMetadata] = useState(bookmark === null)
  const [duplicate, setDuplicate] = useState<Bookmark | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (bookmark || url.trim().length < 4) return
    let cancelled = false
    const timer = setTimeout(() => {
      void notely.bookmarks
        .checkDuplicate({ url })
        .then((result) => !cancelled && setDuplicate(result.duplicate))
        .catch(() => !cancelled && setDuplicate(null))
    }, 350)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [url, bookmark])

  const categoryItems = [
    { value: NONE, label: t('bookmarks.noCategory') },
    ...categories.map((category) => ({ value: category.id, label: category.name }))
  ]
  const projectItems = [
    { value: NONE, label: t('bookmarks.noProject') },
    ...projects.map((project) => ({ value: project.id, label: project.name }))
  ]

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (url.trim().length === 0) return
    setSaving(true)
    try {
      const relations = {
        categoryId: categoryId === NONE ? null : categoryId,
        projectId: projectId === NONE ? null : projectId
      }
      if (bookmark) {
        await update({
          id: bookmark.id,
          patch: {
            url,
            title: title.trim() || bookmark.title,
            description: description.trim() || null,
            isFavorite,
            ...relations
          }
        })
        if (tagIds.join() !== bookmark.tagIds.join()) await setTags(bookmark.id, tagIds)
        toast.success(t('bookmarks.updated'))
      } else {
        const { bookmark: created, metadata } = await create({
          url,
          title: title.trim() || null,
          description: description.trim() || null,
          isFavorite,
          fetchMetadata,
          allowDuplicate: duplicate !== null,
          ...relations
        })
        if (tagIds.length > 0) await setTags(created.id, tagIds)
        if (metadata.warning) {
          toast.warning(t('bookmarks.metadataWarning', { reason: metadata.warning }))
        } else {
          toast.success(t('bookmarks.created'))
        }
      }
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('settings.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{bookmark ? t('bookmarks.editTitle') : t('bookmarks.add')}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <DialogDescription>
          {bookmark ? t('bookmarks.editDescription') : t('bookmarks.addDescription')}
        </DialogDescription>
        <Field>
          <FieldLabel htmlFor="bookmark-url">{t('bookmarks.urlLabel')}</FieldLabel>
          <Input
            id="bookmark-url"
            autoFocus
            placeholder="https://example.com/article"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            required
          />
          {duplicate && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              {t('bookmarks.duplicateWarning', { title: duplicate.title })}
            </p>
          )}
        </Field>
        <Field>
          <FieldLabel htmlFor="bookmark-title">{t('bookmarks.titleLabel')}</FieldLabel>
          <Input
            id="bookmark-title"
            placeholder={bookmark ? '' : t('bookmarks.titleAuto')}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="bookmark-description">{t('bookmarks.descriptionLabel')}</FieldLabel>
          <Textarea
            id="bookmark-description"
            rows={2}
            placeholder={bookmark ? '' : t('bookmarks.descriptionAuto')}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel>{t('bookmarks.categoryLabel')}</FieldLabel>
            <SelectField
              label={t('bookmarks.categoryLabel')}
              items={categoryItems}
              value={categoryId}
              onChange={setCategoryId}
            />
          </Field>
          <Field>
            <FieldLabel>{t('bookmarks.projectLabel')}</FieldLabel>
            <SelectField
              label={t('bookmarks.projectLabel')}
              items={projectItems}
              value={projectId}
              onChange={setProjectId}
            />
          </Field>
        </div>
        <Field>
          <FieldLabel>{t('tags.title')}</FieldLabel>
          <TagPicker value={tagIds} onChange={setTagIds} />
        </Field>
        <div className="flex flex-col gap-2">
          <CheckRow
            id="bookmark-favorite"
            label={t('bookmarks.favorite')}
            checked={isFavorite}
            onChange={setIsFavorite}
          />
          {!bookmark && (
            <CheckRow
              id="bookmark-fetch"
              label={t('bookmarks.fetchMetadata')}
              checked={fetchMetadata}
              onChange={setFetchMetadata}
            />
          )}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={saving || url.trim().length === 0}>
          {saving && <LoaderCircleIcon className="animate-spin" />}
          {saving && !bookmark && fetchMetadata
            ? t('bookmarks.fetching')
            : bookmark
              ? t('common.save')
              : t('common.add')}
        </Button>
      </DialogFooter>
    </form>
  )
}

function SelectField({
  label,
  items,
  value,
  onChange
}: {
  label: string
  items: Array<{ value: string; label: string }>
  value: string
  onChange: (value: string) => void
}) {
  return (
    <Select items={items} value={value} onValueChange={(next) => onChange(String(next))}>
      <SelectTrigger className="w-full" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function CheckRow({
  id,
  label,
  checked,
  onChange
}: {
  id: string
  label: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-sm">
      <Checkbox id={id} checked={checked} onCheckedChange={(value) => onChange(value === true)} />
      {label}
    </label>
  )
}
