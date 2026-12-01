import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  BookmarkIcon,
  CopyIcon,
  ExternalLinkIcon,
  LayoutGridIcon,
  ListIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  SettingsIcon,
  StarIcon,
  Trash2Icon,
  TriangleAlertIcon
} from 'lucide-react'
import { toast } from 'sonner'
import type { Bookmark } from '@shared/schemas/bookmarks'
import { displayHost } from '@shared/utils/url'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { EmptyState } from '@/components/shared/empty-state'
import { PageShell } from '@/components/shared/page-shell'
import { useT, type Translate } from '@/i18n'
import { notely } from '@/lib/notely-api'
import { cn } from '@/lib/utils'
import { useBookmarksStore } from '@/stores/bookmarks-store'
import { useProjectsStore } from '@/stores/projects-store'
import { GRID_VIEW_ENABLED } from '@/lib/view-mode'
import { useUiStore } from '@/stores/ui-store'
import { Favicon } from '@/components/shared/favicon'
import { BookmarkDialog } from './bookmark-dialog'
import { CategoriesDialog } from './categories-dialog'

const FAVORITES = '__favorites'

export function BookmarksPage(): React.JSX.Element {
  const t = useT()
  const [searchParams, setSearchParams] = useSearchParams()
  const { bookmarks, categories, status, error, load, toggleFavorite, remove, refresh } =
    useBookmarksStore()
  const projects = useProjectsStore((state) => state.projects)
  const savedView = useUiStore((state) => state.bookmarksView)
  const view = GRID_VIEW_ENABLED ? savedView : 'list'
  const setView = useUiStore((state) => state.setBookmarksView)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [projectFilter, setProjectFilter] = useState('all')
  const [dialog, setDialog] = useState<{ open: boolean; bookmark: Bookmark | null }>({
    open: false,
    bookmark: null
  })
  const [manageCategories, setManageCategories] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<Bookmark | null>(null)

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setSearchParams({}, { replace: true })
      void Promise.resolve().then(() => setDialog({ open: true, bookmark: null }))
    }
  }, [searchParams, setSearchParams])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return bookmarks
      .filter((bookmark) =>
        category === 'all'
          ? true
          : category === FAVORITES
            ? bookmark.isFavorite
            : bookmark.categoryId === category
      )
      .filter((bookmark) => projectFilter === 'all' || bookmark.projectId === projectFilter)
      .filter(
        (bookmark) =>
          needle.length === 0 ||
          `${bookmark.title} ${bookmark.url} ${bookmark.description ?? ''}`
            .toLowerCase()
            .includes(needle)
      )
  }, [bookmarks, category, projectFilter, query])

  const categoryItems = [
    { value: 'all', label: t('bookmarks.allCategories') },
    { value: FAVORITES, label: t('bookmarks.favoritesOnly') },
    ...categories.map((item) => ({
      value: item.id,
      label: item.bookmarkCount > 0 ? `${item.name} (${item.bookmarkCount})` : item.name
    }))
  ]
  const projectItems = [
    { value: 'all', label: t('bookmarks.allProjects') },
    ...projects.map((project) => ({ value: project.id, label: project.name }))
  ]

  const fail = (error: unknown) =>
    toast.error(error instanceof Error ? error.message : t('settings.saveFailed'))
  const openUrl = (url: string) =>
    void notely.shell.openExternal(url).catch(() => toast.error(t('common.linkFailed')))
  const copyUrl = (url: string) =>
    void navigator.clipboard
      .writeText(url)
      .then(() => toast.success(t('bookmarks.urlCopied')))
      .catch(() => toast.error(t('settings.saveFailed')))
  const categoryName = (id: string | null) => categories.find((item) => item.id === id)?.name
  const projectName = (id: string | null) => projects.find((project) => project.id === id)?.name
  const refreshOne = (bookmark: Bookmark) =>
    void refresh(bookmark.id)
      .then((metadata) =>
        metadata.warning
          ? toast.warning(t('bookmarks.metadataWarning', { reason: metadata.warning }))
          : toast.success(t('bookmarks.refreshed'))
      )
      .catch(fail)

  const actions = (bookmark: Bookmark) => ({
    open: () => openUrl(bookmark.url),
    copy: () => copyUrl(bookmark.url),
    edit: () => setDialog({ open: true, bookmark }),
    favorite: () => void toggleFavorite(bookmark.id).catch(fail),
    refresh: () => refreshOne(bookmark),
    remove: () => setPendingDelete(bookmark)
  })

  const loading = status === 'loading' && bookmarks.length === 0

  return (
    <PageShell
      title={t('bookmarks.title')}
      description={t('bookmarks.description')}
      actions={
        <>
          <Button variant="outline" size="sm" onClick={() => setManageCategories(true)}>
            <SettingsIcon />
            {t('bookmarks.categories')}
          </Button>
          <Button onClick={() => setDialog({ open: true, bookmark: null })}>
            <PlusIcon />
            {t('bookmarks.add')}
          </Button>
        </>
      }
      toolbar={
        <>
          <InputGroup className="h-8 w-64">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              placeholder={t('bookmarks.searchPlaceholder')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </InputGroup>
          <Select
            items={categoryItems}
            value={category}
            onValueChange={(value) => setCategory(String(value))}
          >
            <SelectTrigger size="sm" className="w-48" aria-label={t('bookmarks.categoryLabel')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {categoryItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            items={projectItems}
            value={projectFilter}
            onValueChange={(value) => setProjectFilter(String(value))}
          >
            <SelectTrigger size="sm" className="w-44" aria-label={t('bookmarks.projectLabel')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {projectItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex-1" />
          <span className="text-muted-foreground text-xs">
            {t('bookmarks.count', { count: visible.length })}
          </span>
          {GRID_VIEW_ENABLED && (
            <ToggleGroup
              value={[view]}
              onValueChange={(value) => value[0] && setView(value[0] as typeof view)}
              variant="outline"
              size="sm"
            >
              <ToggleGroupItem value="grid" aria-label={t('projects.gridView')}>
                <LayoutGridIcon />
              </ToggleGroupItem>
              <ToggleGroupItem value="list" aria-label={t('projects.listView')}>
                <ListIcon />
              </ToggleGroupItem>
            </ToggleGroup>
          )}
        </>
      }
    >
      <div className="px-6 py-5">
        {status === 'error' ? (
          <EmptyState
            icon={TriangleAlertIcon}
            title={t('bookmarks.loadFailed')}
            description={error ?? undefined}
            action={
              <Button variant="outline" onClick={() => void load()}>
                {t('common.retry')}
              </Button>
            }
          />
        ) : loading ? (
          <div
            className={cn(
              view === 'grid' ? 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3' : 'flex flex-col gap-2'
            )}
          >
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton
                key={index}
                className={view === 'grid' ? 'h-28 rounded-xl' : 'h-12 rounded-lg'}
              />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={BookmarkIcon}
            title={bookmarks.length === 0 ? t('bookmarks.noneTitle') : t('bookmarks.emptyTitle')}
            description={t('bookmarks.emptyDescription')}
            action={
              bookmarks.length === 0 ? (
                <Button onClick={() => setDialog({ open: true, bookmark: null })}>
                  <PlusIcon />
                  {t('bookmarks.add')}
                </Button>
              ) : undefined
            }
          />
        ) : view === 'grid' ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((bookmark) => (
              <BookmarkMenu key={bookmark.id} t={t} bookmark={bookmark} actions={actions(bookmark)}>
                <Card size="sm" className="group h-full">
                  <CardContent className="flex h-full flex-col gap-2.5">
                    <div className="flex items-start gap-3">
                      <Favicon bookmark={bookmark} />
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          className="block max-w-full truncate text-left text-sm font-medium hover:underline"
                          onClick={() => openUrl(bookmark.url)}
                          title={bookmark.url}
                        >
                          {bookmark.title}
                        </button>
                        <div className="text-muted-foreground truncate text-xs">
                          {displayHost(bookmark.url)}
                        </div>
                      </div>
                      <FavoriteButton
                        t={t}
                        active={bookmark.isFavorite}
                        onClick={actions(bookmark).favorite}
                      />
                    </div>
                    <p className="text-muted-foreground line-clamp-2 min-h-8 flex-1 text-xs">
                      {bookmark.description ?? ''}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {categoryName(bookmark.categoryId) && (
                        <Badge variant="secondary">{categoryName(bookmark.categoryId)}</Badge>
                      )}
                      {projectName(bookmark.projectId) && (
                        <Badge variant="outline">{projectName(bookmark.projectId)}</Badge>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </BookmarkMenu>
            ))}
          </div>
        ) : (
          <div className="flex flex-col divide-y rounded-lg border">
            {visible.map((bookmark) => (
              <BookmarkMenu key={bookmark.id} t={t} bookmark={bookmark} actions={actions(bookmark)}>
                <div className="hover:bg-accent/30 flex items-center gap-3 px-3 py-2">
                  <Favicon bookmark={bookmark} size="sm" />
                  <button
                    type="button"
                    className="w-48 shrink-0 truncate text-left text-sm font-medium hover:underline xl:w-60"
                    onClick={() => openUrl(bookmark.url)}
                    title={bookmark.url}
                  >
                    {bookmark.title}
                  </button>
                  <span
                    className="text-muted-foreground min-w-0 flex-1 truncate text-xs"
                    title={bookmark.description ?? undefined}
                  >
                    {bookmark.description || '—'}
                  </span>
                  <span className="text-muted-foreground w-44 shrink-0 truncate text-xs">
                    {displayHost(bookmark.url)}
                  </span>
                  {categoryName(bookmark.categoryId) && (
                    <Badge variant="secondary">{categoryName(bookmark.categoryId)}</Badge>
                  )}
                  <FavoriteButton
                    t={t}
                    active={bookmark.isFavorite}
                    onClick={actions(bookmark).favorite}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label={t('bookmarks.openBrowser')}
                    onClick={() => openUrl(bookmark.url)}
                  >
                    <ExternalLinkIcon className="size-3.5" />
                  </Button>
                </div>
              </BookmarkMenu>
            ))}
          </div>
        )}
      </div>

      <BookmarkDialog
        open={dialog.open}
        bookmark={dialog.bookmark}
        categories={categories}
        projects={projects}
        onClose={() => setDialog({ open: false, bookmark: null })}
      />
      <CategoriesDialog open={manageCategories} onClose={() => setManageCategories(false)} />
      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('bookmarks.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('bookmarks.deleteDescription', { title: pendingDelete?.title ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (!pendingDelete) return
                void remove(pendingDelete.id)
                  .then(() => toast.success(t('bookmarks.deleted')))
                  .catch(fail)
                setPendingDelete(null)
              }}
            >
              {t('common.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  )
}

interface BookmarkActions {
  open: () => void
  copy: () => void
  edit: () => void
  favorite: () => void
  refresh: () => void
  remove: () => void
}

function BookmarkMenu({
  t,
  bookmark,
  actions,
  children
}: {
  t: Translate
  bookmark: Bookmark
  actions: BookmarkActions
  children: React.ReactElement
}) {
  return (
    <ContextMenu>
      <ContextMenuTrigger render={children} />
      <ContextMenuContent className="w-52">
        <ContextMenuItem onClick={actions.open}>
          <ExternalLinkIcon />
          {t('bookmarks.openBrowser')}
        </ContextMenuItem>
        <ContextMenuItem onClick={actions.copy}>
          <CopyIcon />
          {t('bookmarks.copyUrl')}
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onClick={actions.edit}>
          <PencilIcon />
          {t('common.edit')}
        </ContextMenuItem>
        <ContextMenuItem onClick={actions.favorite}>
          <StarIcon />
          {bookmark.isFavorite ? t('bookmarks.removeFavorite') : t('bookmarks.favorite')}
        </ContextMenuItem>
        <ContextMenuItem onClick={actions.refresh}>
          <RefreshCwIcon />
          {t('bookmarks.refresh')}
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive" onClick={actions.remove}>
          <Trash2Icon />
          {t('common.delete')}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

function FavoriteButton({
  t,
  active,
  onClick
}: {
  t: Translate
  active: boolean
  onClick: () => void
}) {
  const label = active ? t('bookmarks.removeFavorite') : t('bookmarks.favorite')
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label={label}
            onClick={onClick}
          />
        }
      >
        <StarIcon className={cn('size-3.5', active && 'fill-amber-400 text-amber-400')} />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
