import { NavLink, useLocation } from 'react-router'
import { LayoutGridIcon, ListIcon } from 'lucide-react'
import {
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem
} from '@/components/ui/sidebar'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useT, type Translate } from '@/i18n'
import { readableTextColor } from '@/lib/color'
import { initials } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/settings-store'
import { useTasksStore } from '@/stores/tasks-store'
import type { Project } from '@shared/schemas/projects'
import type { FavoriteProjectsView } from '@shared/schemas/settings'

/** Fallback color for projects without one (same as the project avatar). */
const DEFAULT_PROJECT_COLOR = '#475569'

/** Favorite projects in the sidebar, as a grid of tiles or as rows with a summary line. */
export function FavoriteProjects({ projects }: { projects: Project[] }): React.JSX.Element {
  const t = useT()
  const location = useLocation()
  const view = useSettingsStore((state) => state.settings.appearance.favoriteProjectsView)
  const updateSettings = useSettingsStore((state) => state.update)
  const openByProject = useTasksStore((state) => state.summary.openByProject)

  const isActive = (project: Project) => location.pathname.startsWith(`/projects/${project.id}`)
  const summaryOf = (project: Project) =>
    favoriteSummary(t, project, openByProject[project.id] ?? 0)
  const nextView: FavoriteProjectsView = view === 'grid' ? 'list' : 'grid'
  const toggleLabel = nextView === 'grid' ? t('nav.favoritesShowGrid') : t('nav.favoritesShowList')

  return (
    <SidebarGroup>
      <SidebarGroupLabel className="text-sidebar-foreground/90">
        {t('nav.favoriteProjects')}
      </SidebarGroupLabel>
      <Tooltip>
        <TooltipTrigger
          render={
            <SidebarGroupAction
              aria-label={toggleLabel}
              onClick={() =>
                void updateSettings({ appearance: { favoriteProjectsView: nextView } })
              }
              className="text-sidebar-foreground/80 hover:text-sidebar-foreground"
            />
          }
        >
          {nextView === 'grid' ? <LayoutGridIcon /> : <ListIcon />}
        </TooltipTrigger>
        <TooltipContent side="right">{toggleLabel}</TooltipContent>
      </Tooltip>
      <SidebarGroupContent>
        {view === 'grid' ? (
          <FavoriteGrid projects={projects} isActive={isActive} summaryOf={summaryOf} />
        ) : (
          <SidebarMenu>
            {projects.map((project) => (
              <SidebarMenuItem key={project.id}>
                <SidebarMenuButton
                  render={<NavLink to={`/projects/${project.id}`} />}
                  isActive={isActive(project)}
                  tooltip={project.name}
                  className="h-12 gap-2.5 px-2 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-1!"
                >
                  <ProjectMark
                    project={project}
                    className="size-7 rounded-[8px] text-xs group-data-[collapsible=icon]:size-6 group-data-[collapsible=icon]:rounded-[7px] group-data-[collapsible=icon]:text-[10px]"
                    logoClassName="p-1 group-data-[collapsible=icon]:p-0.5"
                  />
                  <span className="flex min-w-0 flex-col gap-0.5 leading-tight group-data-[collapsible=icon]:hidden">
                    <span className="truncate font-semibold">{project.name}</span>
                    <span className="truncate text-[11px] font-medium opacity-75">
                      {summaryOf(project)}
                    </span>
                  </span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        )}
      </SidebarGroupContent>
    </SidebarGroup>
  )
}

function FavoriteGrid({
  projects,
  isActive,
  summaryOf
}: {
  projects: Project[]
  isActive: (project: Project) => boolean
  summaryOf: (project: Project) => string
}): React.JSX.Element {
  const t = useT()
  const active = projects.find(isActive)
  return (
    <>
      <ul className="grid grid-cols-4 gap-2 px-2 pt-0.5 group-data-[collapsible=icon]:grid-cols-1 group-data-[collapsible=icon]:justify-items-center group-data-[collapsible=icon]:px-0">
        {projects.map((project) => (
          <li key={project.id} className="min-w-0">
            <Tooltip>
              <TooltipTrigger
                render={
                  <NavLink
                    to={`/projects/${project.id}`}
                    aria-label={project.name}
                    className={cn(
                      'relative block rounded-[11px] outline-none',
                      'focus-visible:outline-sidebar-foreground focus-visible:outline-2 focus-visible:outline-offset-4',
                      'transition-transform hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0'
                    )}
                  />
                }
              >
                <ProjectMark
                  project={project}
                  className={cn(
                    'aspect-square w-full rounded-[11px] text-sm',
                    'group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:rounded-[9px] group-data-[collapsible=icon]:text-[11px]',
                    isActive(project) &&
                      'ring-sidebar-foreground ring-offset-sidebar ring-2 ring-offset-2'
                  )}
                  logoClassName="p-1.5 group-data-[collapsible=icon]:p-1"
                  letters={2}
                />
              </TooltipTrigger>
              <TooltipContent side="right" className="flex flex-col items-start gap-0.5">
                <span className="font-semibold">{project.name}</span>
                <span className="opacity-80">{summaryOf(project)}</span>
              </TooltipContent>
            </Tooltip>
          </li>
        ))}
      </ul>
      {active && (
        <p className="text-sidebar-foreground/85 truncate px-2 pt-2 text-xs group-data-[collapsible=icon]:hidden">
          {t('nav.favoriteOpenNow')}{' '}
          <span className="text-sidebar-foreground font-semibold">{active.name}</span>
        </p>
      )}
    </>
  )
}

/** "3 open tasks · 12 notes" under a favorite project. */
function favoriteSummary(t: Translate, project: Project, open: number): string {
  const tasks =
    open === 0
      ? t('nav.favoriteNoOpenTasks')
      : open === 1
        ? t('nav.favoriteOpenTasksOne')
        : t('nav.favoriteOpenTasks', { count: open })
  const notes =
    project.counts.notes === 1
      ? t('nav.favoriteNotesOne')
      : t('nav.favoriteNotes', { count: project.counts.notes })
  return `${tasks} · ${notes}`
}

/**
 * A project's logo on a chip in the sidebar's accent colour (so it follows the light, dark and
 * primary-framed themes instead of a fixed white), or its initials on the project color; size
 * comes from `className`. The chip's padding is a fixed size in `logoClassName`: percentage padding
 * would be measured against the parent's width and squeeze the logo to nothing inside a wide menu
 * button.
 */
function ProjectMark({
  project,
  className,
  logoClassName,
  letters = 1
}: {
  project: Project
  className?: string
  logoClassName?: string
  letters?: 1 | 2
}): React.JSX.Element {
  if (project.logoUrl) {
    return (
      <span
        aria-hidden
        className={cn(
          'bg-sidebar-accent ring-sidebar-foreground/15 flex shrink-0 items-center justify-center overflow-hidden shadow-2xs ring-1',
          className,
          logoClassName
        )}
      >
        <img
          src={project.logoUrl}
          alt=""
          draggable={false}
          className="size-full min-h-0 min-w-0 object-contain"
        />
      </span>
    )
  }
  const color = project.color ?? DEFAULT_PROJECT_COLOR
  return (
    <span
      aria-hidden
      className={cn(
        'ring-sidebar-foreground/20 flex shrink-0 items-center justify-center leading-none font-semibold ring-1',
        className
      )}
      style={{ backgroundColor: color, color: readableTextColor(color) }}
    >
      {initials(project.name).slice(0, letters)}
    </span>
  )
}
