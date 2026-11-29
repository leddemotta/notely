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
  SidebarSeparator
} from '@/components/ui/sidebar'
import { ThemeSwitcher } from '@/components/shared/theme-switcher'
import { useAppInfo } from '@/hooks/use-app-info'
import { useT } from '@/i18n'
import { NAV_ICON_CLASS, NAV_LABEL_KEYS } from '@/lib/navigation'
import { useTasksStore } from '@/stores/tasks-store'
import { useProjectsStore } from '@/stores/projects-store'
import { useSettingsStore } from '@/stores/settings-store'
import { useVaultStore } from '@/stores/vault-store'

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
    <Sidebar collapsible="icon">
      <SidebarHeader className="app-region-drag bg-primary h-16 shrink-0 flex-row items-center gap-2 px-3">
        {/* Primary band edge to edge: always the dark-mode logo and icon (the icon when collapsed).
            Clicking it goes back to the start route (the index redirect). */}
        <NavLink
          to="/"
          className="app-region-no-drag focus-visible:ring-primary-foreground/60 flex items-center rounded-md outline-none focus-visible:ring-2"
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
            className="hidden size-6 shrink-0 select-none group-data-[collapsible=icon]:block"
          />
        </NavLink>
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
                      <span>{label}</span>
                    </SidebarMenuButton>
                    {item.id === 'tasks' && pendingToday > 0 && (
                      <SidebarMenuBadge>{pendingToday}</SidebarMenuBadge>
                    )}
                    {(item.id === 'api-keys' || item.id === 'passwords') && vaultLocked && (
                      <SidebarMenuBadge>
                        <LockIcon className="text-muted-foreground size-3" />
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
            <SidebarGroupLabel>{t('nav.favoriteProjects')}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {favorites.map((project) => (
                  <SidebarMenuItem key={project.id}>
                    <SidebarMenuButton
                      render={<NavLink to={`/projects/${project.id}`} />}
                      isActive={location.pathname.startsWith(`/projects/${project.id}`)}
                      tooltip={project.name}
                    >
                      <span
                        className="flex size-4 shrink-0 items-center justify-center"
                        aria-hidden
                      >
                        <span
                          className="size-2.5 rounded-full"
                          style={{ backgroundColor: project.color ?? undefined }}
                        />
                      </span>
                      <span>{project.name}</span>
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
              <span>{t('nav.settings')}</span>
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
              <span className="flex-1">
                {vaultLocked ? t('nav.vaultLocked') : t('nav.vaultUnlocked')}
              </span>
              {!vaultLocked && (
                <span className="text-muted-foreground text-xs group-data-[collapsible=icon]:hidden">
                  {t('nav.lock')}
                </span>
              )}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <SidebarSeparator className="mx-0" />
        <div className="text-muted-foreground truncate px-2 py-1 text-[11px] group-data-[collapsible=icon]:hidden">
          Notely {info?.version ?? '…'}
        </div>
      </SidebarFooter>
    </Sidebar>
  )
}
