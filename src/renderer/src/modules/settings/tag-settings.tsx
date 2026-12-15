import { useEffect, useState } from 'react'
import { CheckIcon, PlusIcon, TagIcon, Trash2Icon } from 'lucide-react'
import { toast } from 'sonner'
import { TAG_COLORS, type Tag, type TagColor } from '@shared/schemas/tags'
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { EmptyState } from '@/components/shared/empty-state'
import { tagColorClasses } from '@/lib/tag-colors'
import { useT, type MessageKey } from '@/i18n'
import { cn } from '@/lib/utils'
import { useTagsStore } from '@/stores/tags-store'

const COLOR_KEYS: Record<TagColor, MessageKey> = {
  red: 'tags.colors.red',
  orange: 'tags.colors.orange',
  amber: 'tags.colors.amber',
  green: 'tags.colors.green',
  teal: 'tags.colors.teal',
  blue: 'tags.colors.blue',
  violet: 'tags.colors.violet',
  pink: 'tags.colors.pink'
}

const failed = (fallback: string) => (error: unknown) =>
  toast.error(error instanceof Error ? error.message : fallback)

/** Settings › Tags: the shared tag list (create, rename, colour, delete). */
export function TagSettings(): React.JSX.Element {
  const t = useT()
  const tags = useTagsStore((state) => state.tags)
  const load = useTagsStore((state) => state.load)
  const create = useTagsStore((state) => state.create)
  const [name, setName] = useState('')
  const [removing, setRemoving] = useState<Tag | null>(null)
  const remove = useTagsStore((state) => state.remove)

  useEffect(() => {
    void load().catch(() => undefined)
  }, [load])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return
    try {
      await create({ name: name.trim() })
      setName('')
    } catch (error) {
      failed(t('tags.createFailed'))(error)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground text-xs">{t('tags.settingsDescription')}</p>
      <form onSubmit={(event) => void submit(event)} className="flex gap-2">
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t('tags.newPlaceholder')}
          aria-label={t('tags.newPlaceholder')}
          maxLength={40}
          className="h-8 max-w-64"
        />
        <Button type="submit" size="sm" disabled={!name.trim()}>
          <PlusIcon />
          {t('tags.new')}
        </Button>
      </form>
      {tags.length === 0 ? (
        <EmptyState icon={TagIcon} title={t('tags.empty')} description={t('tags.emptyHint')} />
      ) : (
        <ul data-slot="settings-group-body" className="divide-y rounded-lg border">
          {tags.map((tag) => (
            <TagRow key={tag.id} tag={tag} onDelete={() => setRemoving(tag)} />
          ))}
        </ul>
      )}
      <AlertDialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('tags.deleteTitle', { name: removing?.name ?? '' })}
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              {t('tags.deleteDescription', { count: removing?.usage ?? 0 })}
            </AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (removing) void remove(removing.id).catch(failed(t('settings.saveFailed')))
                setRemoving(null)
              }}
            >
              {t('common.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function TagRow({ tag, onDelete }: { tag: Tag; onDelete: () => void }): React.JSX.Element {
  const t = useT()
  const update = useTagsStore((state) => state.update)
  const [draft, setDraft] = useState(tag.name)

  const rename = () => {
    const next = draft.trim()
    if (!next || next === tag.name) {
      setDraft(tag.name)
      return
    }
    void update({ id: tag.id, name: next }).catch((error: unknown) => {
      setDraft(tag.name)
      failed(t('settings.saveFailed'))(error)
    })
  }

  const recolor = (color: TagColor | null) =>
    void update({ id: tag.id, color }).catch(failed(t('settings.saveFailed')))

  return (
    <li data-slot="tag-row" className="flex items-center gap-3 px-3 py-2">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t('tags.color', { name: tag.name })}
            />
          }
        >
          <span className={cn('size-3 rounded-full', tagColorClasses(tag.color).dot)} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-40">
          {[null, ...TAG_COLORS].map((color) => (
            <DropdownMenuItem key={color ?? 'none'} onClick={() => recolor(color)}>
              <span className={cn('size-3 rounded-full', tagColorClasses(color).dot)} />
              <span className="flex-1">{t(color ? COLOR_KEYS[color] : 'tags.colors.none')}</span>
              {tag.color === color && <CheckIcon className="size-3.5" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Input
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={rename}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') {
            setDraft(tag.name)
            event.currentTarget.blur()
          }
        }}
        maxLength={40}
        aria-label={t('tags.rename', { name: tag.name })}
        className="hover:border-input focus-visible:border-input h-8 flex-1 border-transparent bg-transparent shadow-none"
      />
      <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
        {t('tags.usage', { count: tag.usage })}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="text-muted-foreground hover:text-destructive"
        aria-label={t('tags.delete', { name: tag.name })}
        onClick={onDelete}
      >
        <Trash2Icon />
      </Button>
    </li>
  )
}
