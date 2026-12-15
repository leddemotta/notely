import { ExternalLinkIcon, PencilIcon, StarIcon } from 'lucide-react'
import type { Bookmark } from '@shared/schemas/bookmarks'
import { displayHost } from '@shared/utils/url'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Favicon } from '@/components/shared/favicon'
import { TagList } from '@/components/shared/tags'
import { useT } from '@/i18n'
import { cn } from '@/lib/utils'

/** Compact bookmark rows in up to three columns: the layout shared by Bookmarks and project Links. */
export const BOOKMARK_GRID = 'grid gap-2 md:grid-cols-2 xl:grid-cols-3'

interface BookmarkRowProps {
  bookmark: Bookmark
  /** Category name shown after the host, when the bookmark has one. */
  category?: string
  onOpen: () => void
  onEdit: () => void
  onToggleFavorite: () => void
}

/** One compact row: favicon, title (opens the link), host · category, and the row actions. */
export function BookmarkRow({
  bookmark,
  category,
  onOpen,
  onEdit,
  onToggleFavorite
}: BookmarkRowProps): React.JSX.Element {
  const t = useT()
  const favoriteLabel = bookmark.isFavorite
    ? t('bookmarks.removeFavorite')
    : t('bookmarks.favorite')
  return (
    <div
      data-slot="bookmark-row"
      className="group bg-card hover:bg-accent/30 flex items-center gap-2.5 rounded-lg border py-1.5 pr-1.5 pl-2.5 transition-colors"
    >
      <Favicon bookmark={bookmark} size="sm" />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          className="block max-w-full truncate text-left text-sm font-medium hover:underline"
          onClick={onOpen}
          title={bookmark.description ? `${bookmark.url}\n${bookmark.description}` : bookmark.url}
        >
          {bookmark.title}
        </button>
        <div className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs">
          <span className="truncate">{displayHost(bookmark.url)}</span>
          {category && (
            <>
              <span aria-hidden>·</span>
              <span className="truncate">{category}</span>
            </>
          )}
          <TagList tagIds={bookmark.tagIds} max={2} className="ml-0.5 flex-nowrap" />
        </div>
      </div>
      <div className="flex shrink-0 items-center">
        <BookmarkRowAction label={favoriteLabel} onClick={onToggleFavorite}>
          <StarIcon
            className={cn('size-3.5', bookmark.isFavorite && 'fill-amber-400 text-amber-400')}
          />
        </BookmarkRowAction>
        <BookmarkRowAction label={t('common.edit')} onClick={onEdit}>
          <PencilIcon className="size-3.5" />
        </BookmarkRowAction>
        <BookmarkRowAction label={t('bookmarks.openBrowser')} onClick={onOpen}>
          <ExternalLinkIcon className="size-3.5" />
        </BookmarkRowAction>
      </div>
    </div>
  )
}

/** A small ghost icon button with its label as tooltip and accessible name. */
export function BookmarkRowAction({
  label,
  onClick,
  children
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground hover:text-foreground size-7"
            aria-label={label}
            onClick={onClick}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
