import { Fragment } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { SearchIcon } from 'lucide-react'
import { NAVIGATION_ITEMS, TITLE_BAR_HEIGHT } from '@shared/constants/app'
import { Button } from '@/components/ui/button'
import { Kbd, KbdGroup } from '@/components/ui/kbd'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from '@/components/ui/breadcrumb'
import { useT, type Translate } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { NAV_LABEL_KEYS } from '@/lib/navigation'
import { isElectron } from '@/lib/notely-api'
import { useProjectsStore } from '@/stores/projects-store'
import { useUiStore } from '@/stores/ui-store'

/** Width reserved for the native Windows caption buttons rendered by the title bar overlay. */
const WINDOW_CONTROLS_WIDTH = 138

const PROJECT_SECTION_KEYS: Record<string, MessageKey> = {
  overview: 'detail.overview',
  notes: 'detail.notes',
  tasks: 'detail.tasks',
  bookmarks: 'detail.bookmarks'
}

const SETTINGS_SECTION_KEYS: Record<string, MessageKey> = {
  general: 'settings.general',
  appearance: 'settings.appearance',
  editor: 'settings.editor',
  security: 'settings.security',
  storage: 'settings.storage',
  backup: 'settings.backup',
  shortcuts: 'settings.shortcuts',
  about: 'settings.about'
}

interface Crumb {
  label: string
  path?: string
}

function useCrumbs(t: Translate): Crumb[] {
  const location = useLocation()
  const params = useParams()
  const projects = useProjectsStore((state) => state.projects)
  const segments = location.pathname.split('/').filter(Boolean)
  const root = NAVIGATION_ITEMS.find((item) => item.path === `/${segments[0] ?? ''}`)
  if (!root) return [{ label: t('nav.notFound') }]
  const crumbs: Crumb[] = [
    { label: t(NAV_LABEL_KEYS[root.id]), path: segments.length > 1 ? root.path : undefined }
  ]
  if (root.id === 'projects' && params.projectId) {
    const project = projects.find((item) => item.id === params.projectId)
    crumbs.push({
      label: project?.name ?? t('nav.project'),
      path: params.section ? `/projects/${params.projectId}` : undefined
    })
    if (params.section) {
      const key = PROJECT_SECTION_KEYS[params.section]
      crumbs.push({ label: key ? t(key) : params.section })
    }
  }
  if (root.id === 'settings' && params.section) {
    const key = SETTINGS_SECTION_KEYS[params.section]
    crumbs.push({ label: key ? t(key) : params.section })
  }
  return crumbs
}

export function TitleBar(): React.JSX.Element {
  const t = useT()
  const crumbs = useCrumbs(t)
  const openPalette = useUiStore((state) => state.setCommandPaletteOpen)

  return (
    <header
      className="app-region-drag bg-background flex shrink-0 items-center gap-2 border-b pl-2"
      style={{ height: TITLE_BAR_HEIGHT, paddingRight: isElectron ? WINDOW_CONTROLS_WIDTH : 8 }}
    >
      <Tooltip>
        <TooltipTrigger render={<SidebarTrigger className="app-region-no-drag" />} />
        <TooltipContent>{t('titlebar.toggleSidebar')}</TooltipContent>
      </Tooltip>
      <Breadcrumb className="app-region-no-drag min-w-0">
        <BreadcrumbList className="flex-nowrap">
          {crumbs.map((crumb, index) => (
            <Fragment key={`${crumb.label}-${index}`}>
              {index > 0 && <BreadcrumbSeparator />}
              <BreadcrumbItem className="min-w-0">
                {crumb.path ? (
                  <BreadcrumbLink render={<Link to={crumb.path} />} className="truncate">
                    {crumb.label}
                  </BreadcrumbLink>
                ) : (
                  <BreadcrumbPage className="truncate">{crumb.label}</BreadcrumbPage>
                )}
              </BreadcrumbItem>
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
      <div className="flex-1" />
      <Button
        variant="outline"
        size="sm"
        className="app-region-no-drag bg-muted/40 text-muted-foreground h-7 w-64 justify-start gap-2 pr-1.5 font-normal"
        onClick={() => openPalette(true)}
      >
        <SearchIcon className="size-3.5" />
        <span className="flex-1 truncate text-left text-xs">{t('titlebar.search')}</span>
        <KbdGroup>
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </Button>
    </header>
  )
}
