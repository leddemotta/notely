import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import {
  ArchiveIcon,
  ExternalLinkIcon,
  FolderKanbanIcon,
  FolderOpenIcon,
  GitBranchIcon,
  GlobeIcon,
  LayoutGridIcon,
  ListIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  Trash2Icon,
  TriangleAlertIcon
} from 'lucide-react'
import { toast } from 'sonner'
import type { Project, ProjectStatus } from '@shared/schemas/projects'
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
import { Card, CardContent } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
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
import { useLocale, useT, type Translate } from '@/i18n'
import { formatRelativeDate, initials } from '@/lib/format'
import { notely } from '@/lib/notely-api'
import { STATUS_BADGE, STATUS_KEYS } from '@/lib/project-status'
import { readableTextColor } from '@/lib/color'
import { cn } from '@/lib/utils'
import { matchesTags } from '@/lib/tag-filter'
import { TagList, TagPicker } from '@/components/shared/tags'
import { useProjectsStore } from '@/stores/projects-store'
import { GRID_VIEW_ENABLED } from '@/lib/view-mode'
import { useUiStore } from '@/stores/ui-store'
import { ProjectEditDialog } from './project-edit-dialog'

type StatusFilter = 'all' | ProjectStatus

export function ProjectsPage(): React.JSX.Element {
  const t = useT()
  const locale = useLocale()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const {
    projects,
    status: loadStatus,
    error,
    load,
    toggleFavorite,
    update,
    remove
  } = useProjectsStore()
  const savedView = useUiStore((state) => state.projectsView)
  const view = GRID_VIEW_ENABLED ? savedView : 'list'
  const setView = useUiStore((state) => state.setProjectsView)
  const openNewProject = useUiStore((state) => state.setNewProjectOpen)

  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [tagFilter, setTagFilter] = useState<string[]>([])
  const [pendingDelete, setPendingDelete] = useState<Project | null>(null)
  const [editing, setEditing] = useState<Project | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (searchParams.get('focus') === 'search') {
      searchRef.current?.focus()
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const visible = useMemo(
    () =>
      projects
        .filter((project) =>
          status === 'all' ? project.status !== 'archived' : project.status === status
        )
        .filter((project) => project.name.toLowerCase().includes(query.toLowerCase()))
        .filter((project) => matchesTags(project.tagIds, tagFilter)),
    [projects, status, query, tagFilter]
  )

  const statusItems = [
    { value: 'all', label: t('projects.statusAll') },
    ...(Object.keys(STATUS_KEYS) as ProjectStatus[]).map((value) => ({
      value,
      label: t(STATUS_KEYS[value])
    }))
  ]

  const openUrl = (url: string) =>
    void notely.shell.openExternal(url).catch(() => toast.error(t('common.linkFailed')))

  const menuProps = (project: Project) => ({
    t,
    project,
    onEdit: () => setEditing(project),
    onFavorite: () => void toggleFavorite(project.id),
    onArchive: () =>
      void update({ id: project.id, patch: { status: 'archived', isFavorite: false } }),
    onDelete: () => setPendingDelete(project),
    onOpenUrl: openUrl,
    onOpenFolder: () => void notely.shell.openProjectFolder({ projectId: project.id })
  })

  const loading = loadStatus === 'loading' && projects.length === 0

  return (
    <PageShell
      title={t('projects.title')}
      description={t('projects.description')}
      actions={
        <Button onClick={() => openNewProject(true)}>
          <PlusIcon />
          {t('projects.new')}
        </Button>
      }
      toolbar={
        <>
          <InputGroup className="h-8 w-64">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              ref={searchRef}
              placeholder={t('projects.searchPlaceholder')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </InputGroup>
          <Select
            items={statusItems}
            value={status}
            onValueChange={(value) => setStatus(value as StatusFilter)}
          >
            <SelectTrigger size="sm" className="w-48" aria-label={t('project.status')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {statusItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <TagPicker variant="filter" value={tagFilter} onChange={setTagFilter} />
          <div className="flex-1" />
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
        {loadStatus === 'error' ? (
          <EmptyState
            icon={TriangleAlertIcon}
            title={t('project.loadFailed')}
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
              view === 'grid'
                ? 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3'
                : 'grid gap-2 md:grid-cols-2 xl:grid-cols-3'
            )}
          >
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton
                key={index}
                className={view === 'grid' ? 'h-36 rounded-xl' : 'h-12 rounded-lg'}
              />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={FolderKanbanIcon}
            title={projects.length === 0 ? t('projects.emptyTitle') : t('projects.noMatchTitle')}
            description={
              projects.length === 0
                ? t('projects.emptyDescription')
                : t('projects.noMatchDescription')
            }
            action={
              <Button onClick={() => openNewProject(true)}>
                <PlusIcon />
                {t('projects.new')}
              </Button>
            }
          />
        ) : view === 'grid' ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((project) => (
              <Card
                key={project.id}
                size="sm"
                className="group hover:bg-accent/30 relative cursor-pointer transition-colors"
                onClick={() => navigate(`/projects/${project.id}`)}
              >
                <CardContent className="flex flex-col gap-3">
                  <div className="flex items-start gap-3">
                    <ProjectAvatar project={project} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-medium">{project.name}</span>
                        {project.isFavorite && (
                          <StarIcon className="size-3.5 shrink-0 fill-amber-400 text-amber-400" />
                        )}
                      </div>
                      <p className="text-muted-foreground line-clamp-2 text-xs">
                        {project.description || t('projects.noDescription')}
                      </p>
                    </div>
                    <ProjectMenu {...menuProps(project)} />
                  </div>
                  <div className="text-muted-foreground flex items-center gap-2 text-xs">
                    <Badge variant={STATUS_BADGE[project.status]}>
                      {t(STATUS_KEYS[project.status])}
                    </Badge>
                    <span>{t('projects.notesCount', { count: project.counts.notes })}</span>
                    <span className="flex-1" />
                    <span>
                      {formatRelativeDate(new Date(project.updatedAt).toISOString(), locale)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div role="list" className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((project) => (
              <div
                key={project.id}
                role="listitem"
                className="group bg-card hover:bg-accent/30 flex items-center gap-2.5 rounded-lg border py-1.5 pr-1.5 pl-2.5 transition-colors"
              >
                <ProjectAvatar project={project} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <Link
                      to={`/projects/${project.id}`}
                      className="truncate text-sm font-medium hover:underline"
                      title={project.description ?? undefined}
                    >
                      {project.name}
                    </Link>
                    {project.isFavorite && (
                      <StarIcon className="size-3.5 shrink-0 fill-amber-400 text-amber-400" />
                    )}
                    {project.isSystem && (
                      <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
                        {t('projects.builtIn')}
                      </Badge>
                    )}
                  </div>
                  <div className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs">
                    <span className="truncate">{t(STATUS_KEYS[project.status])}</span>
                    <span aria-hidden>·</span>
                    <span className="shrink-0">
                      {t('projects.notesCount', { count: project.counts.notes })}
                    </span>
                    <span aria-hidden>·</span>
                    <span className="truncate">
                      {formatRelativeDate(new Date(project.updatedAt).toISOString(), locale)}
                    </span>
                    <TagList tagIds={project.tagIds} max={2} className="ml-0.5 flex-nowrap" />
                  </div>
                </div>
                <ProjectMenu {...menuProps(project)} />
              </div>
            ))}
          </div>
        )}
      </div>

      <ProjectEditDialog project={editing} onClose={() => setEditing(null)} />

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('projects.deleteTitle', { name: pendingDelete?.name ?? '' })}
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>{t('projects.deleteDescription')}</AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (!pendingDelete) return
                const name = pendingDelete.name
                void remove(pendingDelete.id)
                  .then(() => toast.success(t('projects.deleted', { name })))
                  .catch((error: unknown) =>
                    toast.error(error instanceof Error ? error.message : t('settings.saveFailed'))
                  )
              }}
            >
              {t('projects.deleteConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  )
}

export function ProjectAvatar({
  project,
  size = 'default'
}: {
  project: Project
  size?: 'sm' | 'default' | 'lg'
}) {
  const dimension =
    size === 'sm'
      ? 'size-7 text-[11px]'
      : size === 'default'
        ? 'size-9 text-xs'
        : 'size-12 text-base'
  if (project.logoUrl) {
    // Same treatment as the sidebar favourites: the logo covers the tile inside a 4px padding.
    return (
      <span
        aria-hidden
        className={cn(
          'bg-card flex shrink-0 items-center justify-center overflow-hidden rounded-lg border p-1',
          dimension
        )}
      >
        <img
          src={project.logoUrl}
          alt=""
          draggable={false}
          className="size-full min-h-0 min-w-0 rounded-[inherit] object-cover"
        />
      </span>
    )
  }
  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center rounded-lg font-semibold',
        dimension
      )}
      style={{
        backgroundColor: project.color ?? '#475569',
        color: readableTextColor(project.color ?? '#475569')
      }}
      aria-hidden
    >
      {initials(project.name)}
    </div>
  )
}

interface ProjectMenuProps {
  t: Translate
  project: Project
  onEdit: () => void
  onFavorite: () => void
  onArchive: () => void
  onDelete: () => void
  onOpenUrl: (url: string) => void
  onOpenFolder: () => void
}

export function ProjectMenu({
  t,
  project,
  onEdit,
  onFavorite,
  onArchive,
  onDelete,
  onOpenUrl,
  onOpenFolder
}: ProjectMenuProps) {
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  aria-label={t('common.actions')}
                  onClick={(event: React.MouseEvent) => event.stopPropagation()}
                />
              }
            />
          }
        >
          <MoreHorizontalIcon />
        </TooltipTrigger>
        <TooltipContent>{t('common.actions')}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent
        align="end"
        className="w-52"
        onClick={(event) => event.stopPropagation()}
      >
        <DropdownMenuItem onClick={onEdit}>
          <PencilIcon />
          {t('project.edit')}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onFavorite}>
          <StarIcon className={cn(project.isFavorite && 'fill-amber-400 text-amber-400')} />
          {project.isFavorite ? t('projects.removeFavorite') : t('projects.addFavorite')}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onOpenFolder}>
          <FolderOpenIcon />
          {t('project.openFolder')}
        </DropdownMenuItem>
        {project.websiteUrl && (
          <DropdownMenuItem onClick={() => onOpenUrl(project.websiteUrl!)}>
            <GlobeIcon />
            {t('projects.openWebsite')}
            <ExternalLinkIcon className="text-muted-foreground ml-auto size-3" />
          </DropdownMenuItem>
        )}
        {project.repositoryUrl && (
          <DropdownMenuItem onClick={() => onOpenUrl(project.repositoryUrl!)}>
            <GitBranchIcon />
            {t('projects.openRepository')}
            <ExternalLinkIcon className="text-muted-foreground ml-auto size-3" />
          </DropdownMenuItem>
        )}
        {!project.isSystem && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onArchive} disabled={project.status === 'archived'}>
              <ArchiveIcon />
              {t('projects.archive')}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={onDelete}>
              <Trash2Icon />
              {t('common.delete')}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
