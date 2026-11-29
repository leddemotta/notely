import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  BookmarkIcon,
  ExternalLinkIcon,
  FileTextIcon,
  FolderOpenIcon,
  GitBranchIcon,
  GlobeIcon,
  KeyRoundIcon,
  ListChecksIcon,
  LockIcon,
  PencilIcon,
  ShieldIcon,
  StarIcon
} from 'lucide-react'
import { toast } from 'sonner'
import type { Task } from '@shared/schemas/tasks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState } from '@/components/shared/empty-state'
import { PageShell } from '@/components/shared/page-shell'
import { RouteError } from '@/components/shared/route-error'
import { useLocale, useT } from '@/i18n'
import { useVaultEntries } from '@/modules/vault/use-vault-entries'
import { useVaultStore } from '@/stores/vault-store'
import { formatRelativeDate, formatShortDate } from '@/lib/format'
import { notely } from '@/lib/notely-api'
import { STATUS_KEYS } from '@/lib/project-status'
import { cn } from '@/lib/utils'
import { useBookmarksStore } from '@/stores/bookmarks-store'
import { Favicon } from '@/components/shared/favicon'
import { BookmarkDialog } from '@/modules/bookmarks/bookmark-dialog'
import { useTasksStore } from '@/stores/tasks-store'
import { todayIso } from '@/lib/format'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { PlusIcon } from 'lucide-react'
import { useProject, useProjectsStore } from '@/stores/projects-store'
import { ProjectEditDialog } from './project-edit-dialog'
import { ProjectAvatar } from './projects-page'

// The notes workspace pulls in the Markdown editors (Milkdown, CodeMirror); load it on demand so
// the rest of the app starts without parsing them.
const NotesWorkspace = lazy(() =>
  import('@/modules/notes/notes-workspace').then((module) => ({ default: module.NotesWorkspace }))
)

/** Stable empty list so the Zustand selector never returns a new reference. */
const NO_TASKS: Task[] = []

const SECTIONS = ['overview', 'notes', 'tasks', 'bookmarks'] as const
type Section = (typeof SECTIONS)[number]

export function ProjectDetailPage(): React.JSX.Element {
  const t = useT()
  const locale = useLocale()
  const { projectId, section: rawSection } = useParams()
  const navigate = useNavigate()
  const project = useProject(projectId)
  const loadStatus = useProjectsStore((state) => state.status)
  const toggleFavorite = useProjectsStore((state) => state.toggleFavorite)
  const bookmarks = useBookmarksStore((state) => state.bookmarks)
  const categories = useBookmarksStore((state) => state.categories)
  const loadBookmarks = useBookmarksStore((state) => state.load)
  const projects = useProjectsStore((state) => state.projects)
  const [addingBookmark, setAddingBookmark] = useState(false)
  const projectTasks = useTasksStore((state) =>
    projectId ? (state.projectTasks[projectId] ?? NO_TASKS) : NO_TASKS
  )
  const loadProjectTasks = useTasksStore((state) => state.loadProject)
  const createTask = useTasksStore((state) => state.create)
  const toggleTask = useTasksStore((state) => state.toggle)
  const [quickTitle, setQuickTitle] = useState('')

  useEffect(() => {
    if (projectId) void loadProjectTasks(projectId)
    void loadBookmarks()
  }, [projectId, loadProjectTasks, loadBookmarks])
  const [editing, setEditing] = useState(false)
  const section: Section = SECTIONS.includes(rawSection as Section)
    ? (rawSection as Section)
    : 'overview'

  const projectBookmarks = useMemo(
    () => bookmarks.filter((bookmark) => bookmark.projectId === projectId),
    [bookmarks, projectId]
  )
  const vaultLocked = useVaultStore((state) => state.locked)
  const apiKeyEntries = useVaultEntries('api_key').entries
  const passwordEntries = useVaultEntries('password').entries
  const apiKeys = apiKeyEntries.filter((key) => key.projectId === projectId).length
  const passwords = passwordEntries.filter((entry) => entry.projectId === projectId).length
  const openTasks = projectTasks.filter((task) => task.status === 'pending').length

  if (!project) {
    if (loadStatus === 'loading' || loadStatus === 'idle') {
      return (
        <div className="flex flex-1 items-center justify-center">
          <Spinner />
        </div>
      )
    }
    return <RouteError notFound />
  }

  const openUrl = (url: string) =>
    void notely.shell.openExternal(url).catch(() => toast.error(t('common.linkFailed')))

  return (
    <PageShell
      title={project.name}
      description={section === 'notes' ? undefined : project.description || undefined}
      scroll={section !== 'notes'}
      compact={section === 'notes'}
      actions={
        <>
          <Button
            variant="ghost"
            size="icon"
            aria-label={
              project.isFavorite ? t('projects.removeFavorite') : t('projects.addFavorite')
            }
            onClick={() => void toggleFavorite(project.id)}
          >
            <StarIcon className={cn(project.isFavorite && 'fill-amber-400 text-amber-400')} />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            <PencilIcon />
            {t('common.edit')}
          </Button>
          {project.websiteUrl && (
            <Button variant="outline" size="sm" onClick={() => openUrl(project.websiteUrl!)}>
              <GlobeIcon />
              {t('detail.website')}
              <ExternalLinkIcon className="text-muted-foreground size-3" />
            </Button>
          )}
          {project.repositoryUrl && (
            <Button variant="outline" size="sm" onClick={() => openUrl(project.repositoryUrl!)}>
              <GitBranchIcon />
              {t('detail.repository')}
              <ExternalLinkIcon className="text-muted-foreground size-3" />
            </Button>
          )}
        </>
      }
      toolbar={
        <Tabs
          value={section}
          onValueChange={(value) => navigate(`/projects/${project.id}/${value}`)}
        >
          <TabsList variant="line">
            <TabsTrigger value="overview">{t('detail.overview')}</TabsTrigger>
            <TabsTrigger value="notes">
              {t('detail.notes')}{' '}
              <span className="text-muted-foreground">{project.counts.notes}</span>
            </TabsTrigger>
            <TabsTrigger value="tasks">
              {t('detail.tasks')} <span className="text-muted-foreground">{openTasks}</span>
            </TabsTrigger>
            <TabsTrigger value="bookmarks">
              {t('detail.bookmarks')}{' '}
              <span className="text-muted-foreground">{projectBookmarks.length}</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      }
    >
      {section === 'overview' && (
        <div className="grid gap-4 px-6 py-5 lg:grid-cols-3">
          <Card size="sm" className="lg:col-span-2">
            <CardHeader>
              <CardTitle>{t('detail.aboutTitle')}</CardTitle>
              <CardDescription>
                {project.description || t('projects.noDescription')}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex items-start gap-4">
              <ProjectAvatar project={project} size="lg" />
              <dl className="grid flex-1 grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
                <dt className="text-muted-foreground">{t('detail.status')}</dt>
                <dd>
                  <Badge variant="secondary">{t(STATUS_KEYS[project.status])}</Badge>
                </dd>
                <dt className="text-muted-foreground">{t('detail.updated')}</dt>
                <dd>{formatRelativeDate(new Date(project.updatedAt).toISOString(), locale)}</dd>
                <dt className="text-muted-foreground">{t('detail.website')}</dt>
                <dd className="truncate">
                  {project.websiteUrl ?? <span className="text-muted-foreground">—</span>}
                </dd>
                <dt className="text-muted-foreground">{t('detail.repository')}</dt>
                <dd className="truncate">
                  {project.repositoryUrl ?? <span className="text-muted-foreground">—</span>}
                </dd>
              </dl>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void notely.shell.openProjectFolder({ projectId: project.id })}
              >
                <FolderOpenIcon />
                {t('project.openFolder')}
              </Button>
            </CardContent>
          </Card>
          <Card size="sm">
            <CardHeader>
              <CardTitle>{t('detail.credentialsTitle')}</CardTitle>
              <CardDescription>{t('detail.credentialsDescription')}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              <Link
                to="/api-keys"
                className="hover:bg-accent/40 flex items-center gap-2 rounded-md border px-3 py-2"
              >
                <KeyRoundIcon className="text-muted-foreground size-4" />
                <span className="flex-1">{t('detail.apiKeys')}</span>
                <Badge variant="outline">
                  {vaultLocked ? <LockIcon className="size-3" /> : apiKeys}
                </Badge>
              </Link>
              <Link
                to="/passwords"
                className="hover:bg-accent/40 flex items-center gap-2 rounded-md border px-3 py-2"
              >
                <ShieldIcon className="text-muted-foreground size-4" />
                <span className="flex-1">{t('detail.passwords')}</span>
                <Badge variant="outline">
                  {vaultLocked ? <LockIcon className="size-3" /> : passwords}
                </Badge>
              </Link>
            </CardContent>
          </Card>
          <Stat
            icon={FileTextIcon}
            label={t('detail.notes')}
            value={project.counts.notes}
            onClick={() => navigate(`/projects/${project.id}/notes`)}
          />
          <Stat
            icon={ListChecksIcon}
            label={t('detail.openTasks')}
            value={openTasks}
            onClick={() => navigate(`/projects/${project.id}/tasks`)}
          />
          <Stat
            icon={BookmarkIcon}
            label={t('detail.bookmarks')}
            value={projectBookmarks.length}
            onClick={() => navigate(`/projects/${project.id}/bookmarks`)}
          />
        </div>
      )}

      {section === 'notes' && (
        <Suspense
          fallback={
            <div className="flex flex-1 items-center justify-center">
              <Spinner />
            </div>
          }
        >
          <NotesWorkspace projectId={project.id} />
        </Suspense>
      )}

      {section === 'tasks' && (
        <div className="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-5">
          <form
            onSubmit={(event) => {
              event.preventDefault()
              const value = quickTitle.trim()
              if (!value) return
              setQuickTitle('')
              void createTask({
                title: value,
                projectId: project.id,
                scheduledDate: todayIso()
              }).catch((error: unknown) =>
                toast.error(error instanceof Error ? error.message : t('settings.saveFailed'))
              )
            }}
          >
            <InputGroup>
              <InputGroupAddon>
                <PlusIcon />
              </InputGroupAddon>
              <InputGroupInput
                placeholder={t('tasks.projectQuickAdd')}
                value={quickTitle}
                onChange={(event) => setQuickTitle(event.target.value)}
              />
            </InputGroup>
          </form>
          {projectTasks.length === 0 ? (
            <EmptyState
              icon={ListChecksIcon}
              title={t('tasks.noProjectTasks')}
              description={t('tasks.noProjectTasksDescription')}
            />
          ) : (
            <ul className="flex flex-col gap-1.5">
              {projectTasks.map((task) => (
                <li
                  key={task.id}
                  className="bg-card flex items-center gap-3 rounded-lg border px-3 py-2"
                >
                  <Checkbox
                    checked={task.status === 'completed'}
                    onCheckedChange={() => void toggleTask(task.id)}
                  />
                  <span
                    className={cn(
                      'flex-1 truncate text-sm',
                      task.status === 'completed' && 'text-muted-foreground line-through'
                    )}
                  >
                    {task.title}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {formatShortDate(task.scheduledDate, locale)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {section === 'bookmarks' && (
        <div className="flex flex-col gap-4 px-6 py-5">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setAddingBookmark(true)}>
              <PlusIcon />
              {t('bookmarks.add')}
            </Button>
          </div>
          {projectBookmarks.length === 0 ? (
            <EmptyState icon={BookmarkIcon} title={t('detail.noBookmarks')} />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {projectBookmarks.map((bookmark) => (
                <Card key={bookmark.id} size="sm">
                  <CardContent className="flex items-start gap-3">
                    <Favicon bookmark={bookmark} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{bookmark.title}</div>
                      <div className="text-muted-foreground truncate text-xs">{bookmark.url}</div>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      aria-label={t('common.open')}
                      onClick={() => openUrl(bookmark.url)}
                    >
                      <ExternalLinkIcon className="size-3.5" />
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
          <BookmarkDialog
            open={addingBookmark}
            bookmark={null}
            categories={categories}
            projects={projects}
            defaultProjectId={project.id}
            onClose={() => setAddingBookmark(false)}
          />
        </div>
      )}

      <ProjectEditDialog project={editing ? project : null} onClose={() => setEditing(false)} />
    </PageShell>
  )
}

function Stat({
  icon: Icon,
  label,
  value,
  onClick
}: {
  icon: typeof FileTextIcon
  label: string
  value: number
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="bg-card hover:bg-accent/40 flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors"
    >
      <Icon className="text-muted-foreground size-4" />
      <span className="flex-1 text-sm">{label}</span>
      <span className="font-heading text-lg font-semibold tabular-nums">{value}</span>
    </button>
  )
}
