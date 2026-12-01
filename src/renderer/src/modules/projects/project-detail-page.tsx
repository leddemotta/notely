import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import {
  BookmarkIcon,
  ExternalLinkIcon,
  FolderOpenIcon,
  GitBranchIcon,
  GlobeIcon,
  ListChecksIcon,
  LockIcon,
  PencilIcon,
  PlusIcon,
  StarIcon
} from 'lucide-react'
import { toast } from 'sonner'
import type { Task } from '@shared/schemas/tasks'
import { displayHost } from '@shared/utils/url'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState } from '@/components/shared/empty-state'
import { Favicon } from '@/components/shared/favicon'
import { PageShell } from '@/components/shared/page-shell'
import { RouteError } from '@/components/shared/route-error'
import { useLocale, useT } from '@/i18n'
import { formatRelativeDate, formatShortDate, todayIso } from '@/lib/format'
import { notely } from '@/lib/notely-api'
import { STATUS_KEYS } from '@/lib/project-status'
import { cn } from '@/lib/utils'
import { BookmarkDialog } from '@/modules/bookmarks/bookmark-dialog'
import { useVaultEntries } from '@/modules/vault/use-vault-entries'
import { useBookmarksStore } from '@/stores/bookmarks-store'
import { useMediaStore } from '@/stores/media-store'
import { useProject, useProjectsStore } from '@/stores/projects-store'
import { useTasksStore } from '@/stores/tasks-store'
import { useVaultStore } from '@/stores/vault-store'
import { ProjectCredentials } from './project-credentials'
import { ProjectEditDialog } from './project-edit-dialog'
import { ProjectMedia } from './project-media'
import { ProjectAvatar } from './projects-page'

// The notes workspace pulls in the Markdown editors (Milkdown, CodeMirror); load it on demand so
// the rest of the app starts without parsing them.
const NotesWorkspace = lazy(() =>
  import('@/modules/notes/notes-workspace').then((module) => ({ default: module.NotesWorkspace }))
)

/** Stable empty list so the Zustand selector never returns a new reference. */
const NO_TASKS: Task[] = []

const SECTIONS = ['notes', 'tasks', 'bookmarks', 'media', 'credentials'] as const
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
  // A project opens straight on its notes; old "/overview" links land there too.
  const section: Section = SECTIONS.includes(rawSection as Section)
    ? (rawSection as Section)
    : 'notes'

  const projectBookmarks = useMemo(
    () => bookmarks.filter((bookmark) => bookmark.projectId === projectId),
    [bookmarks, projectId]
  )
  const vaultLocked = useVaultStore((state) => state.locked)
  const apiKeys = useVaultEntries('api_key')
  const passwords = useVaultEntries('password')
  const credentialCount =
    apiKeys.entries.filter((entry) => entry.projectId === projectId).length +
    passwords.entries.filter((entry) => entry.projectId === projectId).length
  const openTasks = projectTasks.filter((task) => task.status === 'pending').length
  const mediaFileCount = useMediaStore((state) =>
    projectId ? state.byProject[projectId]?.result?.files.length : undefined
  )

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
      scroll={false}
      className="flex flex-col"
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
        </>
      }
    >
      <section aria-label={t('detail.aboutTitle')} className="shrink-0 px-6 pt-4">
        <Card size="sm" className="rounded-xl shadow-2xs">
          <CardContent className="flex items-center gap-4">
            <ProjectAvatar project={project} size="lg" />
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  'line-clamp-2 text-sm',
                  !project.description && 'text-muted-foreground'
                )}
              >
                {project.description || t('projects.noDescription')}
              </p>
              <div className="text-muted-foreground mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <Badge variant="secondary">{t(STATUS_KEYS[project.status])}</Badge>
                <span>
                  {t('detail.updated')}{' '}
                  {formatRelativeDate(new Date(project.updatedAt).toISOString(), locale)}
                </span>
                {project.websiteUrl && (
                  <AboutLink
                    icon={GlobeIcon}
                    label={t('detail.website')}
                    url={project.websiteUrl}
                    onOpen={openUrl}
                  />
                )}
                {project.repositoryUrl && (
                  <AboutLink
                    icon={GitBranchIcon}
                    label={t('detail.repository')}
                    url={project.repositoryUrl}
                    onOpen={openUrl}
                  />
                )}
              </div>
            </div>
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
      </section>

      <Tabs
        value={section}
        onValueChange={(value) => navigate(`/projects/${project.id}/${value}`)}
        className="shrink-0 border-b px-6 pt-3"
      >
        <TabsList variant="line">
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
          <TabsTrigger value="media">
            {t('detail.media')}{' '}
            {mediaFileCount !== undefined && (
              <span className="text-muted-foreground">{mediaFileCount}</span>
            )}
          </TabsTrigger>
          <TabsTrigger value="credentials">
            {t('detail.credentials')}{' '}
            <span className="text-muted-foreground">
              {vaultLocked ? <LockIcon className="inline size-3" /> : credentialCount}
            </span>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {section === 'notes' && (
        <div className="flex min-h-0 flex-1 flex-col px-6 py-4">
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center">
                <Spinner />
              </div>
            }
          >
            <NotesWorkspace projectId={project.id} />
          </Suspense>
        </div>
      )}

      {section === 'tasks' && (
        <div className="min-h-0 flex-1 overflow-y-auto">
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
        </div>
      )}

      {section === 'bookmarks' && (
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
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

      {section === 'media' && (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <ProjectMedia projectId={project.id} />
        </div>
      )}

      {section === 'credentials' && (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <ProjectCredentials
            projectId={project.id}
            projects={projects}
            apiKeys={apiKeys}
            passwords={passwords}
          />
        </div>
      )}

      <ProjectEditDialog project={editing ? project : null} onClose={() => setEditing(false)} />
    </PageShell>
  )
}

/** Website / repository link in the About band; only rendered when the URL is set. */
function AboutLink({
  icon: Icon,
  label,
  url,
  onOpen
}: {
  icon: typeof GlobeIcon
  label: string
  url: string
  onOpen: (url: string) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(url)}
      title={url}
      aria-label={`${label}: ${url}`}
      className="hover:text-foreground inline-flex max-w-64 items-center gap-1 transition-colors"
    >
      <Icon className="size-3.5 shrink-0" />
      <span className="truncate">{displayHost(url)}</span>
      <ExternalLinkIcon className="size-3 shrink-0" />
    </button>
  )
}
