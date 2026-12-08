import { useEffect } from 'react'
import { NavLink, useLocation } from 'react-router'
import {
  LinkIcon,
  FolderKanbanIcon,
  ListChecksIcon,
  LockIcon,
  SettingsIcon,
  ShieldIcon
} from 'lucide-react'
import { NAVIGATION_ITEMS, type NavigationItemId } from '@shared/constants/app'
import logoDark from '@/assets/logo-dark.webp'
import notelyIconDark from '@/assets/notely-icon-dark.webp'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger
} from '@/components/ui/sidebar'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useT } from '@/i18n'
import { NAV_ICON_CLASS, NAV_LABEL_KEYS } from '@/lib/navigation'
import { useTasksStore } from '@/stores/tasks-store'
import { useProjectsStore } from '@/stores/projects-store'
import { useSettingsStore } from '@/stores/settings-store'
import { useVaultStore } from '@/stores/vault-store'
import { CountBadge } from '@/components/shared/count-badge'
import { FavoriteProjects } from '@/components/shared/favorite-projects'

const ICONS: Record<NavigationItemId, React.ComponentType<{ className?: string }>> = {
  tasks: ListChecksIcon,
  projects: FolderKanbanIcon,
  bookmarks: LinkIcon,
  passwords: ShieldIcon,
  settings: SettingsIcon
}

export function AppSidebar(): React.JSX.Element {
  const t = useT()
  const location = useLocation()
  const projects = useProjectsStore((state) => state.projects)
  const summary = useTasksStore((state) => state.summary)
  const loadSummary = useTasksStore((state) => state.loadSummary)
  const showFavorites = useSettingsStore((state) => state.settings.appearance.showFavoriteProjects)
  const vaultLocked = useVaultStore((state) => state.locked)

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
            <SidebarMenu data-tour="nav">
              {mainItems.map((item) => {
                const Icon = ICONS[item.id]
                const label = t(NAV_LABEL_KEYS[item.id])
                return (
                  <SidebarMenuItem key={item.id} data-tour={`nav-${item.id}`}>
                    <SidebarMenuButton
                      render={<NavLink to={item.path} />}
                      isActive={isActive(item.path)}
                      tooltip={label}
                    >
                      <Icon className={NAV_ICON_CLASS} />
                      <span className="font-semibold">{label}</span>
                    </SidebarMenuButton>
                    {item.id === 'tasks' && pendingToday > 0 && (
                      <SidebarMenuBadge>
                        <CountBadge
                          value={pendingToday}
                          className="text-sidebar dark:text-sidebar bg-white"
                        />
                      </SidebarMenuBadge>
                    )}
                    {item.id === 'passwords' && vaultLocked && (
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

        {showFavorites && favorites.length > 0 && <FavoriteProjects projects={favorites} />}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem data-tour="nav-settings">
            <SidebarMenuButton
              render={<NavLink to={settingsItem.path} />}
              isActive={isActive(settingsItem.path)}
              tooltip={t('nav.settings')}
            >
              <SettingsIcon className={NAV_ICON_CLASS} />
              <span className="font-semibold">{t('nav.settings')}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
