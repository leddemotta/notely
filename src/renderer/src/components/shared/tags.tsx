import { useState } from 'react'
import { PlusIcon, TagIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import { MAX_TAGS_PER_ITEM, type Tag } from '@shared/schemas/tags'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useT } from '@/i18n'
import { cn } from '@/lib/utils'
import { tagColorClasses } from '@/lib/tag-colors'
import { useTagMap } from '@/hooks/use-tag-map'
import { useTagsStore } from '@/stores/tags-store'

export function TagChip({
  tag,
  className,
  onRemove
}: {
  tag: Tag
  className?: string
  onRemove?: () => void
}): React.JSX.Element {
  const t = useT()
  const colors = tagColorClasses(tag.color)
  return (
    <span
      data-slot="tag-chip"
      className={cn(
        'inline-flex h-5 max-w-40 items-center gap-1 rounded-full px-2 text-[11px] leading-none font-medium',
        colors.chip,
        className
      )}
    >
      <span className="truncate">{tag.name}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={t('tags.removeTag', { name: tag.name })}
          className="-mr-1 rounded-full p-0.5 opacity-70 hover:opacity-100"
        >
          <XIcon className="size-2.5" />
        </button>
      )}
    </span>
  )
}

/** Chips of the known tags among `tagIds` (unknown ids, of deleted tags, are skipped). */
export function TagList({
  tagIds,
  max,
  className
}: {
  tagIds: readonly string[]
  /** Show at most this many, then "+N". */
  max?: number
  className?: string
}): React.JSX.Element | null {
  const map = useTagMap()
  const known = tagIds.map((id) => map.get(id)).filter((tag): tag is Tag => tag !== undefined)
  if (known.length === 0) return null
  const shown = max !== undefined ? known.slice(0, max) : known
  const hidden = known.length - shown.length
  return (
    <span
      data-slot="tag-list"
      className={cn('flex min-w-0 flex-wrap items-center gap-1', className)}
    >
      {shown.map((tag) => (
        <TagChip key={tag.id} tag={tag} />
      ))}
      {hidden > 0 && (
        <span
          className="text-muted-foreground text-[11px]"
          title={known
            .slice(shown.length)
            .map((tag) => tag.name)
            .join(', ')}
        >
          +{hidden}
        </span>
      )}
    </span>
  )
}

interface TagPickerProps {
  value: readonly string[]
  onChange: (tagIds: string[]) => void
  /** `field`: chips plus an "Add tag" button (forms). `filter`: one compact button (lists). */
  variant?: 'field' | 'filter'
  /** Filters cannot create tags. */
  allowCreate?: boolean
  className?: string
  disabled?: boolean
}

/**
 * Picks tags from the shared list, with search; typing a new name offers to create it. In the
 * `field` variant the chosen tags show as removable chips next to the button.
 */
export function TagPicker({
  value,
  onChange,
  variant = 'field',
  allowCreate = variant === 'field',
  className,
  disabled = false
}: TagPickerProps): React.JSX.Element {
  const t = useT()
  const map = useTagMap()
  const tags = useTagsStore((state) => state.tags)
  const createTag = useTagsStore((state) => state.create)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const selected = new Set(value)
  const trimmed = query.trim()
  const exact = tags.some((tag) => tag.name.toLowerCase() === trimmed.toLowerCase())
  const full = value.length >= MAX_TAGS_PER_ITEM

  const toggle = (id: string) => {
    if (selected.has(id)) onChange(value.filter((item) => item !== id))
    else if (!full) onChange([...value, id])
  }

  const create = async () => {
    if (!trimmed || exact || full) return
    try {
      const tag = await createTag({ name: trimmed })
      onChange([...value, tag.id])
      setQuery('')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('tags.createFailed'))
    }
  }

  const chosen = value.map((id) => map.get(id)).filter((tag): tag is Tag => tag !== undefined)

  const trigger =
    variant === 'filter' ? (
      <Button
        type="button"
        variant={value.length > 0 ? 'secondary' : 'outline'}
        size="sm"
        disabled={disabled}
        className="gap-1.5"
        title={t('tags.filter')}
      />
    ) : (
      <Button
        type="button"
        variant="outline"
        size="xs"
        disabled={disabled}
        className="gap-1 rounded-full"
        aria-label={t('tags.add')}
      />
    )

  return (
    <div className={cn('flex min-w-0 flex-wrap items-center gap-1', className)}>
      {variant === 'field' &&
        chosen.map((tag) => (
          <TagChip key={tag.id} tag={tag} onRemove={disabled ? undefined : () => toggle(tag.id)} />
        ))}
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) setQuery('')
        }}
      >
        <PopoverTrigger render={trigger}>
          {variant === 'filter' ? (
            <>
              <TagIcon className="size-3.5" />
              {value.length > 0 ? t('tags.filterCount', { count: value.length }) : t('tags.title')}
            </>
          ) : (
            <>
              {chosen.length === 0 ? (
                <TagIcon className="size-3" />
              ) : (
                <PlusIcon className="size-3" />
              )}
              {chosen.length === 0 && t('tags.add')}
            </>
          )}
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 gap-0 p-0">
          <Command loop>
            <CommandInput
              value={query}
              onValueChange={setQuery}
              placeholder={allowCreate ? t('tags.searchOrCreate') : t('tags.search')}
            />
            <CommandList className="max-h-64">
              <CommandEmpty>{allowCreate ? t('tags.emptyCreate') : t('tags.empty')}</CommandEmpty>
              {tags.length > 0 && (
                <CommandGroup>
                  {tags.map((tag) => (
                    <CommandItem
                      key={tag.id}
                      value={`${tag.name} ${tag.id}`}
                      data-checked={selected.has(tag.id)}
                      disabled={full && !selected.has(tag.id)}
                      onSelect={() => toggle(tag.id)}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'size-2 shrink-0 rounded-full',
                          tagColorClasses(tag.color).dot
                        )}
                      />
                      <span className="truncate">{tag.name}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
              {allowCreate && trimmed && !exact && (
                <>
                  <CommandSeparator />
                  <CommandGroup forceMount>
                    <CommandItem
                      forceMount
                      value={`__create__ ${trimmed}`}
                      disabled={full}
                      onSelect={() => void create()}
                    >
                      <PlusIcon />
                      <span className="truncate">{t('tags.create', { name: trimmed })}</span>
                    </CommandItem>
                  </CommandGroup>
                </>
              )}
              {variant === 'filter' && value.length > 0 && (
                <>
                  <CommandSeparator />
                  <CommandGroup forceMount>
                    <CommandItem forceMount value="__clear__" onSelect={() => onChange([])}>
                      <XIcon />
                      {t('tags.clearFilter')}
                    </CommandItem>
                  </CommandGroup>
                </>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  )
}
