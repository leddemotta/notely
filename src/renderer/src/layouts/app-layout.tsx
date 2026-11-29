import { useEffect } from 'react'
import { Outlet, useNavigate } from 'react-router'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/shared/app-sidebar'
import { TitleBar } from '@/components/shared/title-bar'
import { CommandPalette } from '@/components/shared/command-palette'
import { NewProjectDialog } from '@/components/shared/new-project-dialog'
import { useGlobalShortcuts } from '@/hooks/use-global-shortcuts'
import { useSettingsStore } from '@/stores/settings-store'
import { useProjectsStore } from '@/stores/projects-store'
import { connectVault } from '@/stores/vault-store'
import { connectUpdates, useUpdatesStore } from '@/stores/updates-store'
import { toast } from 'sonner'
import { useT } from '@/i18n'
import { notely } from '@/lib/notely-api'

export function AppLayout(): React.JSX.Element {
  useGlobalShortcuts()
  const collapsed = useSettingsStore((state) => state.settings.appearance.sidebarCollapsed)
  const update = useSettingsStore((state) => state.update)
  const loadProjects = useProjectsStore((state) => state.load)

  useEffect(() => {
    void loadProjects()
  }, [loadProjects])

  useEffect(() => connectVault(), [])

  const t = useT()
  useEffect(
    () =>
      connectUpdates((next, previous) => {
        if (next.status === previous.status) return
        if (next.status === 'available') {
          toast.info(t('updates.available', { version: next.availableVersion ?? '' }), {
            duration: 15_000,
            action: {
              label: t('updates.download'),
              onClick: () => void useUpdatesStore.getState().download()
            }
          })
        } else if (next.status === 'downloaded') {
          toast.success(t('updates.downloaded', { version: next.availableVersion ?? '' }), {
            duration: Infinity,
            action: {
              label: t('updates.restart'),
              onClick: () => void useUpdatesStore.getState().install()
            }
          })
        }
      }),
    [t]
  )

  const navigate = useNavigate()
  useEffect(
    () =>
      notely.app.onCommand(({ command }) => {
        if (command === 'new-task') navigate('/tasks?focus=new')
        else navigate('/settings')
      }),
    [navigate]
  )

  return (
    <SidebarProvider
      open={!collapsed}
      onOpenChange={(open) => void update({ appearance: { sidebarCollapsed: !open } })}
      className="h-svh min-h-0 overflow-hidden"
    >
      <AppSidebar />
      <SidebarInset className="h-svh min-h-0 overflow-hidden">
        <TitleBar />
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <Outlet />
        </div>
      </SidebarInset>
      <CommandPalette />
      <NewProjectDialog />
    </SidebarProvider>
  )
}
