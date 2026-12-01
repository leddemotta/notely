import { useEffect } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import {
  BookmarkIcon,
  FolderKanbanIcon,
  KeyRoundIcon,
  ListChecksIcon,
  LockIcon,
  LockOpenIcon,
  SettingsIcon,
  ShieldIcon
} from 'lucide-react'
import { toast } from 'sonner'
import { NAVIGATION_ITEMS, type NavigationItemId } from '@shared/constants/app'
import logoDark from '@/assets/logo-dark.webp'
import notelyIconDark from '@/assets/notely-icon-dark.webp'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
  SidebarTrigger
} from '@/components/ui/sidebar'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ThemeSwitcher } from '@/components/shared/theme-switcher'
import { useAppInfo } from '@/hooks/use-app-info'
import { useT } from '@/i18n'
import { NAV_ICON_CLASS, NAV_LABEL_KEYS } from '@/lib/navigation'
import { useTasksStore } from '@/stores/tasks-store'
import { useProjectsStore } from '@/stores/projects-store'
import { useSettingsStore } from '@/stores/settings-store'
import { useVaultStore } from '@/stores/vault-store'
import { readableTextColor } from '@/lib/color'
import { initials } from '@/lib/format'
import type { Project } from '@shared/schemas/projects'

const ICONS: Record<NavigationItemId, React.ComponentType<{ className?: string }>> = {
  tasks: ListChecksIcon,
  projects: FolderKanbanIcon,
  bookmarks: BookmarkIcon,
  'api-keys': KeyRoundIcon,
  passwords: ShieldIcon,
  settings: SettingsIcon
}

export function AppSidebar(): React.JSX.Element {
  const t = useT()
  const location = useLocation()
  const navigate = useNavigate()
  const projects = useProjectsStore((state) => state.projects)
  const summary = useTasksStore((state) => state.summary)
  const loadSummary = useTasksStore((state) => state.loadSummary)
  const showFavorites = useSettingsStore((state) => state.settings.appearance.showFavoriteProjects)
  const vaultLocked = useVaultStore((state) => state.locked)
  const lockVault = useVaultStore((state) => state.lock)
  const { info } = useAppInfo()

  const favorites = projects.filter(
    (project) => project.isFavorite && project.status !== 'archived'
  )
  const pendingToday = summary.pendingToday

  useEffect(() => {
    void loadSummary()
  }, [loadSummary])
  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`)
  const mainItems = NAVIGATION_ITEMS.filter((item) => item.id !== 'settings')
  const settingsItem = NAVIGATION_ITEMS.find((item) => item.id === 'settings')!

  return (
    <Sidebar
      variant="inset"
      collapsible="icon"
      className="app-shell-primary text-sidebar-foreground"
    >
      <SidebarHeader className="app-region-drag shrink-0 flex-row items-center gap-2 px-2 py-2.5 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:gap-2 group-data-[collapsible=icon]:px-2 group-data-[collapsible=icon]:py-2">
        {/* Always the dark-mode logo and icon on the primary shell (the icon when collapsed).
            Clicking it goes back to the start route (the index redirect). */}
        <NavLink
          to="/"
          className="app-region-no-drag focus-visible:ring-sidebar-ring flex items-center justify-center rounded-xl outline-none group-data-[collapsible=icon]:size-8 focus-visible:ring-2"
        >
          <img
            src={logoDark}
            alt="Notely"
            draggable={false}
            className="h-8 w-auto select-none group-data-[collapsible=icon]:hidden"
          />
          <img
            src={notelyIconDark}
            alt="Notely"
            draggable={false}
            className="hidden size-7 shrink-0 select-none group-data-[collapsible=icon]:block"
          />
        </NavLink>
        <Tooltip>
          <TooltipTrigger
            render={
              <SidebarTrigger className="app-region-no-drag text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground dark:hover:bg-sidebar-accent ml-auto group-data-[collapsible=icon]:ml-0" />
            }
          />
          <TooltipContent side="right">{t('titlebar.toggleSidebar')}</TooltipContent>
        </Tooltip>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainItems.map((item) => {
                const Icon = ICONS[item.id]
                const label = t(NAV_LABEL_KEYS[item.id])
                return (
                  <SidebarMenuItem key={item.id}>
                    <SidebarMenuButton
                      render={<NavLink to={item.path} />}
                      isActive={isActive(item.path)}
                      tooltip={label}
                    >
                      <Icon className={NAV_ICON_CLASS} />
                      <span className="font-semibold">{label}</span>
                    </SidebarMenuButton>
                    {item.id === 'tasks' && pendingToday > 0 && (
                      <SidebarMenuBadge>{pendingToday}</SidebarMenuBadge>
                    )}
                    {(item.id === 'api-keys' || item.id === 'passwords') && vaultLocked && (
                      <SidebarMenuBadge>
                        <LockIcon className="text-sidebar-foreground/90 size-3" />
                      </SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {showFavorites && favorites.length > 0 && (
          <SidebarGroup>
            <SidebarGroupLabel className="text-sidebar-foreground/90">
              {t('nav.favoriteProjects')}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {favorites.map((project) => (
                  <SidebarMenuItem key={project.id}>
                    <SidebarMenuButton
                      render={<NavLink to={`/projects/${project.id}`} />}
                      isActive={location.pathname.startsWith(`/projects/${project.id}`)}
                      tooltip={project.name}
                      className="group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-1.5!"
                    >
                      <FavoriteProjectMark project={project} />
                      <span className="font-semibold">{project.name}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              render={<NavLink to={settingsItem.path} />}
              isActive={isActive(settingsItem.path)}
              tooltip={t('nav.settings')}
            >
              <SettingsIcon className={NAV_ICON_CLASS} />
              <span className="font-semibold">{t('nav.settings')}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <ThemeSwitcher />
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip={vaultLocked ? t('nav.vaultLocked') : t('nav.vaultUnlocked')}
              onClick={() => {
                if (vaultLocked) navigate('/api-keys')
                else {
                  void lockVault()
                  toast.success(t('vault.locked'))
                }
              }}
            >
              {vaultLocked ? (
                <LockIcon className={NAV_ICON_CLASS} />
              ) : (
                <LockOpenIcon className={NAV_ICON_CLASS} />
              )}
              <span className="flex-1 font-semibold">
                {vaultLocked ? t('nav.vaultLocked') : t('nav.vaultUnlocked')}
              </span>
              {!vaultLocked && (
                <span className="text-sidebar-foreground/90 text-xs group-data-[collapsible=icon]:hidden">
                  {t('nav.lock')}
                </span>
              )}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <SidebarSeparator className="mx-0" />
        <div className="text-sidebar-foreground/90 truncate px-2 py-1 text-[11px] group-data-[collapsible=icon]:hidden">
          Notely {info?.version ?? '…'}
        </div>
      </SidebarFooter>
    </Sidebar>
  )
}

/** Fallback color for projects without one (same as the project avatar). */
const DEFAULT_PROJECT_COLOR = '#475569'

/** Small mark for a favorite project: its logo on a rounded white chip, or its initial on the project color. */
function FavoriteProjectMark({ project }: { project: Project }): React.JSX.Element {
  if (project.logoUrl) {
    return (
      <span
        aria-hidden
        className="flex size-5 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white p-0.5 shadow-2xs"
      >
        <img src={project.logoUrl} alt="" draggable={false} className="size-full object-contain" />
      </span>
    )
  }
  const color = project.color ?? DEFAULT_PROJECT_COLOR
  return (
    <span
      aria-hidden
      className="ring-sidebar-foreground/20 flex size-5 shrink-0 items-center justify-center rounded-md text-[10px] leading-none font-semibold ring-1"
      style={{ backgroundColor: color, color: readableTextColor(color) }}
    >
      {initials(project.name).slice(0, 1)}
    </span>
  )
}
