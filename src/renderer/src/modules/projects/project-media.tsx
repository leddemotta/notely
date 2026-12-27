import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckSquareIcon,
  ChevronsUpDownIcon,
  CopyIcon,
  EllipsisIcon,
  ExternalLinkIcon,
  EyeIcon,
  FileAudioIcon,
  FileIcon,
  FileImageIcon,
  FilePlusIcon,
  FileTextIcon,
  FileTypeIcon,
  FileVideoIcon,
  FolderIcon,
  FolderOpenIcon,
  FolderPlusIcon,
  Grid2x2Icon,
  Grid3x3Icon,
  ImagesIcon,
  LayoutGridIcon,
  ListIcon,
  PencilIcon,
  PencilLineIcon,
  PenToolIcon,
  RefreshCwIcon,
  SearchIcon,
  SquareIcon,
  Trash2Icon,
  TriangleAlertIcon
} from 'lucide-react'
import { toast } from 'sonner'
import type { MediaFile, MediaSource } from '@shared/schemas/media'
import { MEDIA_TILE_SIZES, type MediaTileSize, type MediaView } from '@shared/schemas/settings'
import {
  isInMediaLocation,
  MEDIA_GROUPS,
  mediaSubfolders,
  type MediaGroup,
  type MediaLocation
} from '@shared/utils/media'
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
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Spinner } from '@/components/ui/spinner'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { EmptyState } from '@/components/shared/empty-state'
import { useLocale, useT, type MessageKey } from '@/i18n'
import { formatBytes, formatRelativeDate } from '@/lib/format'
import { MEDIA_GROUP_KEYS } from '@/lib/media-labels'
import { cn } from '@/lib/utils'
import { useMediaStore, useProjectMedia } from '@/stores/media-store'
import { useSettingsStore } from '@/stores/settings-store'
import { MediaFolderNav } from './media-folder-nav'
import { MediaRenameDialog, type MediaRename } from './media-rename-dialog'
import { MediaThumbnail } from './media-thumbnail'
import { MediaViewer } from './media-viewer'

type GroupFilter = MediaGroup | 'all'

type SortKey = 'name' | 'type' | 'size' | 'modified' | 'source'
interface SortState {
  key: SortKey
  direction: 'asc' | 'desc'
}
/** Newest first until a column header is clicked. */
const DEFAULT_SORT: SortState = { key: 'modified', direction: 'desc' }

/** Stable empty lists so memoized selectors do not recompute on every render. */
const NO_SOURCES: MediaSource[] = []
const NO_FILES: MediaFile[] = []

/**
 * Files are rendered progressively: this many at first, the same again each time the sentinel
 * at the bottom scrolls into view. Thumbnails of a big folder then decode as you scroll instead
 * of all at once.
 */
const PAGE_SIZE = 60

const fileKey = (file: MediaFile) => `${file.sourceId}/${file.relativePath}`

/** Minimum tile width per size; the grid auto-fills as many columns as fit. */
const TILE_MIN_WIDTH: Record<MediaTileSize, string> = {
  small: '7rem',
  medium: '10.5rem',
  large: '14rem',
  xlarge: '20rem'
}

/** Thumbnail width asked for each tile size (tiles grow past their minimum to fill the row). */
const TILE_THUMBNAIL_WIDTH: Record<MediaTileSize, number> = {
  small: 256,
  medium: 256,
  large: 512,
  xlarge: 512
}

const TILE_SIZE_ICONS: Record<MediaTileSize, React.ComponentType<{ className?: string }>> = {
  small: Grid3x3Icon,
  medium: LayoutGridIcon,
  large: Grid2x2Icon,
  xlarge: SquareIcon
}

const TILE_SIZE_KEYS: Record<MediaTileSize, MessageKey> = {
  small: 'media.tileSize.small',
  medium: 'media.tileSize.medium',
  large: 'media.tileSize.large',
  xlarge: 'media.tileSize.xlarge'
}

const GROUP_ICONS: Record<MediaGroup, React.ComponentType<{ className?: string }>> = {
  image: FileImageIcon,
  video: FileVideoIcon,
  audio: FileAudioIcon,
  pdf: FileTextIcon,
  document: FileTypeIcon,
  design: PenToolIcon
}

/** A click waits this long so a double-click (open with the default app) can cancel it. */
const PREVIEW_CLICK_DELAY_MS = 220

/** Absolute Windows path of a scanned file, for the clipboard. */
function absolutePath(source: MediaSource, file: MediaFile): string {
  if (file.relativePath === '') return source.path
  return `${source.path}\\${file.relativePath.split('/').join('\\')}`
}

interface ProjectMediaProps {
  projectId: string
}

/**
 * Media tab of a project: folders and files anywhere on disk linked to the project, listed on
 * demand and grouped by type. Notely only remembers the paths; files are opened with the
 * default Windows application.
 */
export function ProjectMedia({ projectId }: ProjectMediaProps): React.JSX.Element {
  const t = useT()
  const locale = useLocale()
  const media = useProjectMedia(projectId)
  const scan = useMediaStore((state) => state.scan)
  const addSource = useMediaStore((state) => state.addSource)
  const updateSource = useMediaStore((state) => state.updateSource)
  const removeSource = useMediaStore((state) => state.removeSource)
  const openFile = useMediaStore((state) => state.openFile)
  const revealFile = useMediaStore((state) => state.revealFile)
  const openSource = useMediaStore((state) => state.openSource)
  const [pickedGroup, setGroup] = useState<GroupFilter>('all')
  /** The folder the user navigated to; null (always the start) shows every linked folder. */
  const [pickedLocation, setLocation] = useState<MediaLocation | null>(null)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT)
  const tileSize = useSettingsStore((state) => state.settings.appearance.mediaTileSize)
  const view = useSettingsStore((state) => state.settings.appearance.mediaView)
  const updateSettings = useSettingsStore((state) => state.update)
  const [renaming, setRenaming] = useState<MediaSource | null>(null)
  const [label, setLabel] = useState('')
  const [removing, setRemoving] = useState<MediaSource | null>(null)
  const [selecting, setSelecting] = useState(false)
  const [selectedKeys, setSelectedKeys] = useState<ReadonlySet<string>>(() => new Set())
  const [renameTargets, setRenameTargets] = useState<MediaFile[] | null>(null)
  /**
   * Rendering budget, remembered together with what it was granted for: a different filter,
   * sort or view starts again from the first page without an effect.
   */
  const [budget, setBudget] = useState<{ scope: readonly unknown[]; limit: number }>({
    scope: [],
    limit: PAGE_SIZE
  })
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (media.status === 'idle') void scan(projectId)
  }, [projectId, media.status, scan])

  const sources = media.result?.sources ?? NO_SOURCES
  const files = media.result?.files ?? NO_FILES
  const sourcesById = useMemo(
    () => new Map(sources.map((source) => [source.id, source] as const)),
    [sources]
  )
  const sourceCounts = useMemo(() => {
    const result = new Map<string, number>()
    for (const file of files) result.set(file.sourceId, (result.get(file.sourceId) ?? 0) + 1)
    return result
  }, [files])
  /** The picked folder, or the closest place that still exists after a rescan or an unlink. */
  const location = useMemo(() => {
    if (!pickedLocation || !sourcesById.has(pickedLocation.sourceId)) return null
    if (files.some((file) => isInMediaLocation(file, pickedLocation))) return pickedLocation
    return { sourceId: pickedLocation.sourceId, folder: '' }
  }, [pickedLocation, sourcesById, files])
  const located = useMemo(
    () => (location ? files.filter((file) => isInMediaLocation(file, location)) : files),
    [files, location]
  )
  /** With a single linked folder its sub-folders are offered at once, without opening it first. */
  const browsed = useMemo(
    () =>
      location ??
      (sources.length === 1 && sources[0].kind === 'folder'
        ? { sourceId: sources[0].id, folder: '' }
        : null),
    [location, sources]
  )
  const subfolders = useMemo(
    () => (browsed ? mediaSubfolders(located, browsed) : []),
    [located, browsed]
  )
  const counts = useMemo(() => {
    const result: Record<GroupFilter, number> = {
      all: located.length,
      image: 0,
      video: 0,
      audio: 0,
      pdf: 0,
      document: 0,
      design: 0
    }
    for (const file of located) result[file.group] += 1
    return result
  }, [located])
  /** A type with no files in the open folder has no button there, so it does not filter. */
  const group = pickedGroup !== 'all' && counts[pickedGroup] > 0 ? pickedGroup : 'all'
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return located.filter(
      (file) =>
        (group === 'all' || file.group === group) &&
        (needle === '' || file.name.toLowerCase().includes(needle))
    )
  }, [located, group, query])
  /** Files grouped by type in `MEDIA_GROUPS` order, sorted by the chosen column inside each group. */
  const sections = useMemo(() => {
    const byName = (a: MediaFile, b: MediaFile) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    const sourceName = (file: MediaFile) => sourcesById.get(file.sourceId)?.name ?? ''
    const compare: Record<SortKey, (a: MediaFile, b: MediaFile) => number> = {
      name: byName,
      type: (a, b) => a.extension.localeCompare(b.extension) || byName(a, b),
      size: (a, b) => a.sizeBytes - b.sizeBytes || byName(a, b),
      modified: (a, b) => a.modifiedAt - b.modifiedAt || byName(a, b),
      source: (a, b) =>
        sourceName(a).localeCompare(sourceName(b)) ||
        a.relativePath.localeCompare(b.relativePath) ||
        byName(a, b)
    }
    const sign = sort.direction === 'asc' ? 1 : -1
    return MEDIA_GROUPS.map((entry) => ({
      group: entry,
      files: visible
        .filter((file) => file.group === entry)
        .sort((a, b) => sign * compare[sort.key](a, b))
    })).filter((section) => section.files.length > 0)
  }, [visible, sort, sourcesById])
  /** Every visible file in display order; the batch rename follows this order. */
  const ordered = useMemo(() => sections.flatMap((section) => section.files), [sections])
  /** What the in-app viewer pages through: the visible files it can show, in display order. */
  const previewable = useMemo(() => ordered.filter((file) => file.preview !== null), [ordered])
  const viewerRef = useRef<MediaViewerHandle>(null)
  const preview = (file: MediaFile) => viewerRef.current?.open(file)

  const scope = useMemo(() => [visible, sort, view] as const, [visible, sort, view])
  const sameScope = scope.every((item, index) => item === budget.scope[index])
  const limit = sameScope ? budget.limit : PAGE_SIZE
  const showMore = useCallback(
    () =>
      setBudget((current) => {
        const base = scope.every((item, index) => item === current.scope[index])
          ? current.limit
          : PAGE_SIZE
        return { scope, limit: base + PAGE_SIZE }
      }),
    [scope]
  )
  const shown = Math.min(limit, ordered.length)
  const hasMore = shown < ordered.length
  /** Sections cut to the rendering budget, in order, so the first ones fill up first. */
  const limitedSections = useMemo(() => {
    let budget = shown
    const result: typeof sections = []
    for (const section of sections) {
      if (budget <= 0) break
      result.push({ group: section.group, files: section.files.slice(0, budget) })
      budget -= section.files.length
    }
    return result
  }, [sections, shown])
  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel || !hasMore) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) showMore()
      },
      { rootMargin: '600px 0px' }
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [hasMore, shown, showMore])

  // Selection only counts files that still exist, so a rescan silently drops stale keys.
  const selected = useMemo(() => {
    if (selectedKeys.size === 0) return selectedKeys
    return new Set(files.map(fileKey).filter((key) => selectedKeys.has(key)))
  }, [files, selectedKeys])
  const toggleSelected = useCallback((file: MediaFile) => {
    setSelectedKeys((current) => {
      const next = new Set(current)
      const key = fileKey(file)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }, [])
  const selectAllVisible = () => setSelectedKeys(new Set(ordered.map(fileKey)))
  const clearSelection = () => setSelectedKeys(new Set())
  const stopSelecting = () => {
    setSelecting(false)
    clearSelection()
  }
  const selectedFiles = useMemo(
    () => ordered.filter((file) => selected.has(fileKey(file))),
    [ordered, selected]
  )

  const toggleSort = (key: SortKey) =>
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : // Dates and sizes read best largest first; text columns A to Z.
          { key, direction: key === 'modified' || key === 'size' ? 'desc' : 'asc' }
    )
  const presentGroups = MEDIA_GROUPS.filter((entry) => counts[entry] > 0)

  const fail = (error: unknown, fallback: MessageKey) =>
    toast.error(error instanceof Error && error.message ? error.message : t(fallback))

  const link = (kind: 'folder' | 'file') =>
    void addSource(projectId, kind).catch((error: unknown) => fail(error, 'settings.saveFailed'))

  const copyPath = (file: MediaFile) => {
    const source = sourcesById.get(file.sourceId)
    if (!source) return
    void navigator.clipboard
      .writeText(absolutePath(source, file))
      .then(() => toast.success(t('media.pathCopied')))
      .catch(() => toast.error(t('common.clipboardUnavailable')))
  }

  const open = (file: MediaFile) =>
    void openFile({ sourceId: file.sourceId, relativePath: file.relativePath }).catch(
      (error: unknown) => fail(error, 'media.actionFailed')
    )
  const reveal = (file: MediaFile) =>
    void revealFile({ sourceId: file.sourceId, relativePath: file.relativePath }).catch(
      (error: unknown) => fail(error, 'media.actionFailed')
    )

  const submitRename = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!renaming) return
    try {
      await updateSource(projectId, { id: renaming.id, patch: { label } })
      setRenaming(null)
    } catch (error) {
      fail(error, 'settings.saveFailed')
    }
  }

  const confirmRemove = async () => {
    if (!removing) return
    try {
      await removeSource(projectId, removing.id)
      setRemoving(null)
    } catch (error) {
      fail(error, 'settings.saveFailed')
    }
  }

  const loading = media.status === 'loading'
  const addActions = (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={() => link('folder')}
        title={t('media.addMoreHint')}
      >
        <FolderPlusIcon />
        {t('media.addFolder')}
      </Button>
      <Button size="sm" variant="outline" onClick={() => link('file')}>
        <FilePlusIcon />
        {t('media.addFile')}
      </Button>
    </>
  )

  return (
    <div className="flex flex-col gap-5 px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-muted-foreground text-sm">
          {sources.length > 0 && (
            <>
              {t('media.linked', { count: sources.length })}
              <span aria-hidden className="mx-1.5">
                ·
              </span>
              {t('media.filesCount', { count: files.length })}
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          {addActions}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void scan(projectId)}
            disabled={loading}
            aria-label={t('media.refresh')}
          >
            {loading ? <Spinner className="size-4" /> : <RefreshCwIcon />}
            {t('media.refresh')}
          </Button>
        </div>
      </div>

      {media.status === 'error' && (
        <div
          role="alert"
          className="border-destructive/40 bg-destructive/10 text-destructive flex items-center gap-2 rounded-xl border px-3 py-2 text-sm"
        >
          <TriangleAlertIcon className="size-4 shrink-0" />
          <span>
            {t('media.scanFailed')}
            {media.error ? `: ${media.error}` : ''}
          </span>
        </div>
      )}

      {sources.length === 0 && media.status !== 'loading' ? (
        <EmptyState
          icon={ImagesIcon}
          title={t('media.noSources')}
          description={t('media.noSourcesDescription')}
          action={<div className="flex gap-2">{addActions}</div>}
        />
      ) : (
        <>
          <section aria-label={t('media.sources')} className="flex flex-wrap gap-2">
            {sources.length > 0 && (
              <button
                type="button"
                aria-pressed={location === null}
                onClick={() => setLocation(null)}
                className={cn(
                  'bg-card hover:border-primary/50 focus-visible:ring-ring/50 flex items-center gap-2 rounded-xl border px-3 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-3',
                  location === null && ACTIVE_CHIP
                )}
              >
                <ImagesIcon className="text-muted-foreground size-4" />
                {t('media.allFolders')}
                <span className="text-muted-foreground text-xs font-normal tabular-nums">
                  {files.length}
                </span>
              </button>
            )}
            {sources.map((source) => (
              <SourceChip
                key={source.id}
                source={source}
                fileCount={sourceCounts.get(source.id) ?? 0}
                active={location?.sourceId === source.id}
                onShow={() => setLocation({ sourceId: source.id, folder: '' })}
                onOpen={() =>
                  void openSource(source.id).catch((error: unknown) =>
                    fail(error, 'media.actionFailed')
                  )
                }
                onRename={() => {
                  setLabel(source.label ?? '')
                  setRenaming(source)
                }}
                onToggleRecursive={() =>
                  void updateSource(projectId, {
                    id: source.id,
                    patch: { recursive: !source.recursive }
                  }).catch((error: unknown) => fail(error, 'settings.saveFailed'))
                }
                onRemove={() => setRemoving(source)}
              />
            ))}
            {/* Another folder is always one click away, right next to the linked ones. */}
            <button
              type="button"
              onClick={() => link('folder')}
              title={t('media.addMoreHint')}
              className="text-muted-foreground hover:text-foreground hover:border-foreground/40 focus-visible:ring-ring/50 flex items-center gap-2 rounded-xl border border-dashed px-3 py-1.5 text-sm outline-none focus-visible:ring-3"
            >
              <FolderPlusIcon className="size-4" />
              {t('media.addFolder')}
            </button>
          </section>
          <p className="text-muted-foreground -mt-3 text-xs">{t('media.addMoreHint')}</p>

          <MediaFolderNav
            location={location}
            source={location ? sourcesById.get(location.sourceId) : undefined}
            subfolders={subfolders}
            onOpenFolder={(folder) => browsed && setLocation({ ...browsed, folder })}
            onShowAll={() => setLocation(null)}
          />

          {files.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="group"
                aria-label={t('media.groups')}
                className="flex flex-wrap items-center gap-1"
              >
                <GroupButton
                  active={group === 'all'}
                  label={t('media.all')}
                  count={counts.all}
                  onClick={() => setGroup('all')}
                />
                {presentGroups.map((entry) => (
                  <GroupButton
                    key={entry}
                    active={group === entry}
                    icon={GROUP_ICONS[entry]}
                    label={t(MEDIA_GROUP_KEYS[entry])}
                    count={counts[entry]}
                    onClick={() => setGroup(entry)}
                  />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selecting ? (
                  <div
                    role="toolbar"
                    aria-label={t('media.select')}
                    className="bg-muted/60 flex h-8 items-center gap-1 rounded-md pr-1 pl-3 text-xs"
                  >
                    <span className="font-medium tabular-nums">
                      {t('media.selected', { count: selectedFiles.length })}
                    </span>
                    <Button size="xs" variant="ghost" onClick={selectAllVisible}>
                      {t('media.selectAll')}
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={clearSelection}
                      disabled={selected.size === 0}
                    >
                      {t('media.selectNone')}
                    </Button>
                    <Button
                      size="xs"
                      variant="secondary"
                      disabled={selectedFiles.length === 0}
                      onClick={() => setRenameTargets(selectedFiles)}
                    >
                      <PencilLineIcon />
                      {t('media.renameSelected')}
                    </Button>
                    <Button size="xs" variant="ghost" onClick={stopSelecting}>
                      {t('media.selectDone')}
                    </Button>
                  </div>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => setSelecting(true)}>
                    <CheckSquareIcon />
                    {t('media.select')}
                  </Button>
                )}
                <InputGroup className="w-56">
                  <InputGroupAddon>
                    <SearchIcon />
                  </InputGroupAddon>
                  <InputGroupInput
                    placeholder={t('media.search')}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    aria-label={t('media.search')}
                  />
                </InputGroup>
                <ToggleGroup
                  value={[view]}
                  onValueChange={(value) => {
                    const next = value[0] as MediaView | undefined
                    if (next && next !== view) {
                      void updateSettings({ appearance: { mediaView: next } }).catch(
                        (error: unknown) => fail(error, 'settings.saveFailed')
                      )
                    }
                  }}
                  variant="outline"
                  size="sm"
                  aria-label={t('media.view')}
                >
                  <Tooltip>
                    <TooltipTrigger
                      render={<ToggleGroupItem value="grid" aria-label={t('media.view.grid')} />}
                    >
                      <LayoutGridIcon />
                    </TooltipTrigger>
                    <TooltipContent>{t('media.view.grid')}</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger
                      render={<ToggleGroupItem value="list" aria-label={t('media.view.list')} />}
                    >
                      <ListIcon />
                    </TooltipTrigger>
                    <TooltipContent>{t('media.view.list')}</TooltipContent>
                  </Tooltip>
                </ToggleGroup>
                {view === 'grid' && (
                  <ToggleGroup
                    value={[tileSize]}
                    onValueChange={(value) => {
                      const next = value[0] as MediaTileSize | undefined
                      if (next && next !== tileSize) {
                        void updateSettings({ appearance: { mediaTileSize: next } }).catch(
                          (error: unknown) => fail(error, 'settings.saveFailed')
                        )
                      }
                    }}
                    variant="outline"
                    size="sm"
                    aria-label={t('media.tileSize')}
                  >
                    {MEDIA_TILE_SIZES.map((size) => {
                      const Icon = TILE_SIZE_ICONS[size]
                      return (
                        <Tooltip key={size}>
                          <TooltipTrigger
                            render={
                              <ToggleGroupItem value={size} aria-label={t(TILE_SIZE_KEYS[size])} />
                            }
                          >
                            <Icon />
                          </TooltipTrigger>
                          <TooltipContent>{t(TILE_SIZE_KEYS[size])}</TooltipContent>
                        </Tooltip>
                      )
                    })}
                  </ToggleGroup>
                )}
              </div>
            </div>
          )}

          {media.result?.truncated && (
            <p className="text-muted-foreground text-xs">
              {t('media.truncated', { count: files.length })}
            </p>
          )}

          {loading && files.length === 0 ? (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          ) : visible.length === 0 ? (
            <EmptyState
              icon={FolderIcon}
              title={t('media.noFiles')}
              description={t('media.noFilesDescription')}
            />
          ) : (
            <div className="flex flex-col gap-6">
              {limitedSections.map((section) => {
                const SectionIcon = GROUP_ICONS[section.group]
                const label = t(MEDIA_GROUP_KEYS[section.group])
                const total = sections.find((item) => item.group === section.group)?.files.length
                return (
                  <section key={section.group} aria-label={label} className="flex flex-col gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-semibold">
                      <SectionIcon className="text-muted-foreground size-4" />
                      {label}
                      <span className="text-muted-foreground font-normal">
                        {total ?? section.files.length}
                      </span>
                    </h3>
                    {view === 'list' ? (
                      <div className="bg-card overflow-hidden rounded-xl border">
                        <Table aria-label={label}>
                          <TableHeader>
                            <TableRow>
                              {selecting && <TableHead className="w-8" />}
                              <TableHead className="w-12" />
                              <SortableHead
                                label={t('media.colName')}
                                sortKey="name"
                                sort={sort}
                                onSort={toggleSort}
                              />
                              <SortableHead
                                label={t('media.colType')}
                                sortKey="type"
                                sort={sort}
                                onSort={toggleSort}
                              />
                              <SortableHead
                                label={t('media.colSize')}
                                sortKey="size"
                                sort={sort}
                                onSort={toggleSort}
                                align="right"
                              />
                              <SortableHead
                                label={t('media.colModified')}
                                sortKey="modified"
                                sort={sort}
                                onSort={toggleSort}
                              />
                              <SortableHead
                                label={t('media.colSource')}
                                sortKey="source"
                                sort={sort}
                                onSort={toggleSort}
                              />
                              <TableHead className="w-10" />
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {section.files.map((file) => (
                              <FileRow
                                key={`${file.sourceId}/${file.relativePath}`}
                                file={file}
                                source={sourcesById.get(file.sourceId)}
                                modified={formatRelativeDate(
                                  new Date(file.modifiedAt).toISOString(),
                                  locale
                                )}
                                onOpen={() => open(file)}
                                onPreview={file.preview ? () => preview(file) : undefined}
                                onReveal={() => reveal(file)}
                                onCopyPath={() => copyPath(file)}
                                onRename={() => setRenameTargets([file])}
                                selecting={selecting}
                                selected={selected.has(fileKey(file))}
                                onToggleSelected={() => toggleSelected(file)}
                              />
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    ) : (
                      <ul
                        aria-label={label}
                        className="grid gap-3"
                        style={{
                          gridTemplateColumns: `repeat(auto-fill, minmax(${TILE_MIN_WIDTH[tileSize]}, 1fr))`
                        }}
                      >
                        {section.files.map((file) => (
                          <FileTile
                            key={`${file.sourceId}/${file.relativePath}`}
                            file={file}
                            source={sourcesById.get(file.sourceId)}
                            modified={formatRelativeDate(
                              new Date(file.modifiedAt).toISOString(),
                              locale
                            )}
                            onOpen={() => open(file)}
                            onPreview={file.preview ? () => preview(file) : undefined}
                            onReveal={() => reveal(file)}
                            onCopyPath={() => copyPath(file)}
                            onRename={() => setRenameTargets([file])}
                            thumbnailWidth={TILE_THUMBNAIL_WIDTH[tileSize]}
                            selecting={selecting}
                            selected={selected.has(fileKey(file))}
                            onToggleSelected={() => toggleSelected(file)}
                          />
                        ))}
                      </ul>
                    )}
                  </section>
                )
              })}
              {hasMore && (
                <div
                  ref={sentinelRef}
                  className="text-muted-foreground flex flex-col items-center gap-2 py-4 text-xs"
                >
                  <span aria-live="polite">
                    {t('media.showing', { shown, total: ordered.length })}
                  </span>
                  <Button size="sm" variant="ghost" onClick={showMore}>
                    {t('media.loadingMore')}
                  </Button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      <MediaViewerHost
        ref={viewerRef}
        files={previewable}
        onOpenExternal={open}
        onReveal={reveal}
        onCopyPath={copyPath}
        onRenamed={() => void scan(projectId)}
      />

      <Dialog open={renaming !== null} onOpenChange={(open) => !open && setRenaming(null)}>
        <DialogContent className="sm:max-w-sm">
          <form onSubmit={(event) => void submitRename(event)} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>{t('media.rename')}</DialogTitle>
            </DialogHeader>
            <DialogBody>
              <DialogDescription className="truncate" title={renaming?.path}>
                {renaming?.path}
              </DialogDescription>
              <Input
                autoFocus
                value={label}
                maxLength={120}
                placeholder={t('media.labelPlaceholder')}
                aria-label={t('media.labelPlaceholder')}
                onChange={(event) => setLabel(event.target.value)}
              />
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRenaming(null)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit">{t('common.save')}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <MediaRenameDialog
        open={renameTargets !== null}
        files={renameTargets ?? NO_FILES}
        onClose={() => setRenameTargets(null)}
        onRenamed={() => {
          clearSelection()
          void scan(projectId)
        }}
      />

      <AlertDialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('media.removeTitle', { name: removing?.name ?? '' })}
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>{t('media.removeDescription')}</AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void confirmRemove()}>
              {t('media.remove')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

interface MediaViewerHandle {
  open: (file: MediaFile) => void
}

/**
 * Keeps which file the viewer shows. It lives outside `ProjectMedia` so that moving through the
 * files with the arrows does not render the whole grid again, and it follows the file by its
 * path, not its position, so a rescan or a rename keeps the same file open.
 */
function MediaViewerHost({
  ref,
  files,
  onOpenExternal,
  onReveal,
  onCopyPath,
  onRenamed
}: {
  ref: React.Ref<MediaViewerHandle>
  files: MediaFile[]
  onOpenExternal: (file: MediaFile) => void
  onReveal: (file: MediaFile) => void
  onCopyPath: (file: MediaFile) => void
  onRenamed: () => void
}) {
  /** `renamedTo`: the key the file gets once the rescan after a rename arrives. */
  const [target, setTarget] = useState<{ key: string; renamedTo?: string } | null>(null)
  useImperativeHandle(ref, () => ({ open: (file) => setTarget({ key: fileKey(file) }) }), [])
  const index = useMemo(() => {
    if (!target) return null
    const position = (key: string | undefined) =>
      key === undefined ? -1 : files.findIndex((file) => fileKey(file) === key)
    const found = position(target.key)
    const resolved = found >= 0 ? found : position(target.renamedTo)
    return resolved >= 0 ? resolved : null
  }, [files, target])
  // The file is gone (deleted, filtered out): forget it, so it does not reopen by itself later.
  if (target && index === null) setTarget(null)
  const step = useCallback(
    (delta: -1 | 1) =>
      // From the latest state, so quick clicks in a row each count.
      setTarget((current) => {
        if (!current) return current
        const at = files.findIndex(
          (file) => fileKey(file) === current.key || fileKey(file) === current.renamedTo
        )
        const next = at >= 0 ? files[at + delta] : undefined
        return next ? { key: fileKey(next) } : current
      }),
    [files]
  )
  const close = useCallback(() => setTarget(null), [])
  const renamed = (renames: MediaRename[]) => {
    const [rename] = renames
    if (rename) {
      const folder = rename.file.relativePath.includes('/')
        ? rename.file.relativePath.slice(0, rename.file.relativePath.lastIndexOf('/') + 1)
        : ''
      // A single-file source keeps its empty relative path.
      const relativePath = rename.file.relativePath === '' ? '' : `${folder}${rename.newName}`
      setTarget({
        key: fileKey(rename.file),
        renamedTo: `${rename.file.sourceId}/${relativePath}`
      })
    }
    onRenamed()
  }
  return (
    <MediaViewer
      files={files}
      index={index}
      onStep={step}
      onClose={close}
      onOpenExternal={onOpenExternal}
      onReveal={onReveal}
      onCopyPath={onCopyPath}
      onRenamed={renamed}
    />
  )
}

function GroupButton({
  active,
  icon: Icon,
  label,
  count,
  onClick
}: {
  active: boolean
  icon?: React.ComponentType<{ className?: string }>
  label: string
  count: number
  onClick: () => void
}) {
  return (
    <Button
      size="sm"
      variant={active ? 'secondary' : 'ghost'}
      aria-pressed={active}
      onClick={onClick}
    >
      {Icon && <Icon className="size-3.5" />}
      {label}
      <span className={cn('text-xs', active ? 'text-foreground/70' : 'text-muted-foreground')}>
        {count}
      </span>
    </Button>
  )
}

/** The chip of the folder being shown. */
const ACTIVE_CHIP = 'border-primary ring-primary/30 ring-2'

/** A linked folder or file: a click shows only its files, ⋯ opens it in Explorer and the rest. */
function SourceChip({
  source,
  fileCount,
  active,
  onShow,
  onOpen,
  onRename,
  onToggleRecursive,
  onRemove
}: {
  source: MediaSource
  fileCount: number
  /** Its files, or those of one of its sub-folders, are the ones being shown. */
  active: boolean
  onShow: () => void
  onOpen: () => void
  onRename: () => void
  onToggleRecursive: () => void
  onRemove: () => void
}) {
  const t = useT()
  const Icon = source.kind === 'folder' ? FolderIcon : FileIcon
  return (
    <div
      className={cn(
        'bg-card flex max-w-xs min-w-0 items-center gap-2 rounded-xl border py-1.5 pr-1 pl-3 text-sm transition-colors',
        source.exists && 'hover:border-primary/50',
        active && ACTIVE_CHIP,
        !source.exists && 'border-dashed opacity-80'
      )}
    >
      <Icon className="text-muted-foreground size-4 shrink-0" />
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              onClick={onShow}
              disabled={!source.exists}
              aria-pressed={active}
              aria-label={t('media.showSource', { name: source.name })}
              className="hover:text-primary min-w-0 text-left disabled:cursor-default disabled:hover:text-current"
            />
          }
        >
          <span className="block truncate font-medium">{source.name}</span>
          <span className="text-muted-foreground block truncate text-xs">{source.path}</span>
        </TooltipTrigger>
        <TooltipContent>{source.path}</TooltipContent>
      </Tooltip>
      {source.exists ? (
        <span className="text-muted-foreground shrink-0 text-xs">{fileCount}</span>
      ) : (
        <Badge variant="outline" className="shrink-0 gap-1">
          <TriangleAlertIcon className="size-3" />
          {t('media.notFound')}
        </Badge>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              className="size-7 shrink-0"
              aria-label={t('media.sourceActions', { name: source.name })}
            />
          }
        >
          <EllipsisIcon className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onClick={onOpen} disabled={!source.exists}>
            <FolderOpenIcon />
            {source.kind === 'folder' ? t('media.openSource') : t('media.reveal')}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onRename}>
            <PencilIcon />
            {t('media.rename')}
          </DropdownMenuItem>
          {source.kind === 'folder' && (
            <DropdownMenuCheckboxItem
              checked={source.recursive}
              onCheckedChange={onToggleRecursive}
            >
              {t('media.recursive')}
            </DropdownMenuCheckboxItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={onRemove}>
            <Trash2Icon />
            {t('media.remove')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

/** Clickable column header: first click sorts, the second one flips the direction. */
function SortableHead({
  label,
  sortKey,
  sort,
  onSort,
  align = 'left'
}: {
  label: string
  sortKey: SortKey
  sort: SortState
  onSort: (key: SortKey) => void
  align?: 'left' | 'right'
}) {
  const t = useT()
  const active = sort.key === sortKey
  const Icon = active
    ? sort.direction === 'asc'
      ? ArrowUpIcon
      : ArrowDownIcon
    : ChevronsUpDownIcon
  return (
    <TableHead
      aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={cn('p-0', align === 'right' && 'text-right')}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        aria-label={t('media.sortBy', { column: label })}
        className={cn(
          'hover:text-foreground inline-flex h-full items-center gap-1 px-2 py-2 font-medium transition-colors',
          align === 'right' ? 'w-full justify-end' : '',
          active ? 'text-foreground' : 'text-muted-foreground'
        )}
      >
        {label}
        <Icon className={cn('size-3.5', !active && 'opacity-50')} />
      </button>
    </TableHead>
  )
}

interface FileItemProps {
  file: MediaFile
  source: MediaSource | undefined
  modified: string
  onOpen: () => void
  /** Opens the in-app viewer; absent for files it cannot show. */
  onPreview?: () => void
  onReveal: () => void
  onCopyPath: () => void
  onRename: () => void
  /** Grid tiles: the thumbnail width to ask for. */
  thumbnailWidth?: number
  /** Selection mode: a checkbox is shown and a click toggles the file instead of focusing it. */
  selecting: boolean
  selected: boolean
  onToggleSelected: () => void
}

/**
 * Click previews (after a short delay, so a double-click can still open the file with its
 * default app instead); in selection mode a click toggles the file.
 */
function usePreviewClick(
  selecting: boolean,
  onToggleSelected: () => void,
  onOpen: () => void,
  onPreview: (() => void) | undefined
) {
  const timer = useRef<number | null>(null)
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
    },
    []
  )
  const cancel = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }
  return {
    onClick: (event: React.MouseEvent) => {
      if (selecting) return onToggleSelected()
      if (!onPreview || event.detail > 1) return
      cancel()
      timer.current = window.setTimeout(() => {
        timer.current = null
        onPreview()
      }, PREVIEW_CLICK_DELAY_MS)
    },
    onDoubleClick: () => {
      if (selecting) return
      cancel()
      onOpen()
    }
  }
}

/** One table row of the list view: double-click or Enter opens, right-click and ⋯ show actions. */
function FileRow({
  file,
  source,
  modified,
  onOpen,
  onPreview,
  onReveal,
  onCopyPath,
  onRename,
  selecting,
  selected,
  onToggleSelected
}: FileItemProps) {
  const t = useT()
  const clicks = usePreviewClick(selecting, onToggleSelected, onOpen, onPreview)
  const Icon = GROUP_ICONS[file.group]
  const folder = file.relativePath.includes('/')
    ? file.relativePath.slice(0, file.relativePath.lastIndexOf('/'))
    : ''
  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={
          <TableRow
            tabIndex={0}
            data-state={selected ? 'selected' : undefined}
            onClick={clicks.onClick}
            onDoubleClick={clicks.onDoubleClick}
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget) return
              if (event.key === 'Enter') onOpen()
              if (!selecting && event.key === ' ' && onPreview) {
                event.preventDefault()
                onPreview()
              }
              if (selecting && event.key === ' ') {
                event.preventDefault()
                onToggleSelected()
              }
            }}
            title={source ? absolutePath(source, file) : file.name}
            className="focus-visible:ring-ring/50 cursor-default outline-none select-none focus-visible:ring-2 focus-visible:ring-inset"
          />
        }
      >
        {selecting && (
          <TableCell className="py-1.5 pr-0">
            <Checkbox
              checked={selected}
              onCheckedChange={onToggleSelected}
              onClick={(event) => event.stopPropagation()}
              aria-label={t('media.selectFile', { name: file.name })}
            />
          </TableCell>
        )}
        <TableCell className="py-1.5">
          <div className="bg-muted/60 flex size-8 items-center justify-center overflow-hidden rounded-md">
            <MediaThumbnail
              file={file}
              width={64}
              compact
              fallback={<Icon className="text-muted-foreground size-4" />}
            />
          </div>
        </TableCell>
        <TableCell className="max-w-xs">
          <div className="truncate font-medium">{file.name}</div>
          {folder && <div className="text-muted-foreground truncate text-xs">{folder}</div>}
        </TableCell>
        <TableCell className="text-muted-foreground whitespace-nowrap">
          {t(MEDIA_GROUP_KEYS[file.group])}
          {file.extension && <span className="ml-1.5 text-xs uppercase">{file.extension}</span>}
        </TableCell>
        <TableCell className="text-muted-foreground text-right whitespace-nowrap tabular-nums">
          {formatBytes(file.sizeBytes)}
        </TableCell>
        <TableCell className="text-muted-foreground whitespace-nowrap">{modified}</TableCell>
        <TableCell className="text-muted-foreground max-w-40 truncate">
          {source?.name ?? ''}
        </TableCell>
        <TableCell className="py-1.5 text-right">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  aria-label={t('media.fileActions', { name: file.name })}
                />
              }
            >
              <EllipsisIcon className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {onPreview && (
                <DropdownMenuItem onClick={onPreview}>
                  <EyeIcon />
                  {t('media.openPreview')}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={onOpen}>
                <ExternalLinkIcon />
                {t('media.openFile')}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onReveal}>
                <FolderOpenIcon />
                {t('media.reveal')}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onRename}>
                <PencilLineIcon />
                {t('media.renameFile')}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onCopyPath}>
                <CopyIcon />
                {t('media.copyPath')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </TableCell>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-52">
        {onPreview && (
          <ContextMenuItem onClick={onPreview}>
            <EyeIcon />
            {t('media.openPreview')}
          </ContextMenuItem>
        )}
        <ContextMenuItem onClick={onOpen}>
          <ExternalLinkIcon />
          {t('media.openFile')}
        </ContextMenuItem>
        <ContextMenuItem onClick={onReveal}>
          <FolderOpenIcon />
          {t('media.reveal')}
        </ContextMenuItem>
        <ContextMenuItem onClick={onRename}>
          <PencilLineIcon />
          {t('media.renameFile')}
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onClick={onCopyPath}>
          <CopyIcon />
          {t('media.copyPath')}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

function FileTile({
  file,
  source,
  modified,
  onOpen,
  onPreview,
  onReveal,
  onCopyPath,
  onRename,
  thumbnailWidth,
  selecting,
  selected,
  onToggleSelected
}: FileItemProps) {
  const t = useT()
  const clicks = usePreviewClick(selecting, onToggleSelected, onOpen, onPreview)
  const Icon = GROUP_ICONS[file.group]
  const description = [
    t(MEDIA_GROUP_KEYS[file.group]),
    file.extension.toUpperCase(),
    formatBytes(file.sizeBytes)
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <li className="min-w-0">
      <ContextMenu>
        <ContextMenuTrigger
          render={
            <button
              type="button"
              onClick={clicks.onClick}
              onDoubleClick={clicks.onDoubleClick}
              onKeyDown={(event) => {
                if (event.key === 'Enter') onOpen()
              }}
              aria-pressed={selecting ? selected : undefined}
              title={`${file.name}\n${source ? absolutePath(source, file) : ''}\n${description}\n${modified}`}
              aria-label={`${file.name}, ${description}`}
              className={cn(
                'group bg-card hover:border-primary/50 focus-visible:ring-ring/50 relative flex w-full flex-col gap-2 rounded-xl border p-2 text-left transition-colors outline-none focus-visible:ring-2',
                selected && 'border-primary ring-primary/30 ring-2'
              )}
            />
          }
        >
          {selecting && (
            <span className="absolute top-3 left-3 z-10">
              <Checkbox
                checked={selected}
                onCheckedChange={onToggleSelected}
                onClick={(event) => event.stopPropagation()}
                aria-label={t('media.selectFile', { name: file.name })}
                className="bg-background/90 shadow-xs"
              />
            </span>
          )}
          <div className="bg-muted/60 flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg">
            <MediaThumbnail
              file={file}
              width={thumbnailWidth}
              fallback={<Icon className="text-muted-foreground size-9" />}
            />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{file.name}</div>
            <div className="text-muted-foreground truncate text-xs">
              {file.extension ? file.extension.toUpperCase() : t(MEDIA_GROUP_KEYS[file.group])}
              <span aria-hidden className="mx-1">
                ·
              </span>
              {formatBytes(file.sizeBytes)}
            </div>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-52">
          {onPreview && (
            <ContextMenuItem onClick={onPreview}>
              <EyeIcon />
              {t('media.openPreview')}
            </ContextMenuItem>
          )}
          <ContextMenuItem onClick={onOpen}>
            <ExternalLinkIcon />
            {t('media.openFile')}
          </ContextMenuItem>
          <ContextMenuItem onClick={onReveal}>
            <FolderOpenIcon />
            {t('media.reveal')}
          </ContextMenuItem>
          <ContextMenuItem onClick={onRename}>
            <PencilLineIcon />
            {t('media.renameFile')}
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem onClick={onCopyPath}>
            <CopyIcon />
            {t('media.copyPath')}
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    </li>
  )
}
