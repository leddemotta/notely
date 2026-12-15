import { useEffect } from 'react'
import { Outlet, useNavigate } from 'react-router'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/shared/app-sidebar'
import { TitleBar } from '@/components/shared/title-bar'
import { CommandPalette } from '@/components/shared/command-palette'
import { NewProjectDialog } from '@/components/shared/new-project-dialog'
import { RecoveryKeyDialog } from '@/components/shared/recovery-key-dialog'
import { UnlockVaultDialog } from '@/components/shared/unlock-vault-dialog'
import { AppTour } from '@/modules/onboarding/app-tour'
import { GoogleCalendarDialog } from '@/modules/daily-tasks/google-calendar-dialog'
import { useGlobalShortcuts } from '@/hooks/use-global-shortcuts'
import { useQuickTimerWatcher } from '@/hooks/use-quick-timer-watcher'
import { useDataSync } from '@/hooks/use-data-sync'
import { useSettingsStore } from '@/stores/settings-store'
import { useProjectsStore } from '@/stores/projects-store'
import { connectDayRollover } from '@/stores/tasks-store'
import { connectVault } from '@/stores/vault-store'
import { connectUpdates, useUpdatesStore } from '@/stores/updates-store'
import { toast } from 'sonner'
import { useT } from '@/i18n'
import { notely } from '@/lib/notely-api'

export function AppLayout(): React.JSX.Element {
  useGlobalShortcuts()
  useQuickTimerWatcher()
  useDataSync()
  const collapsed = useSettingsStore((state) => state.settings.appearance.sidebarCollapsed)
  const update = useSettingsStore((state) => state.update)
  const loadProjects = useProjectsStore((state) => state.load)

  useEffect(() => {
    void loadProjects()
  }, [loadProjects])

  useEffect(() => connectVault(), [])
  useEffect(() => connectDayRollover(), [])

  const t = useT()
  useEffect(
    () =>
      connectUpdates((next, previous) => {
        if (next.status === previous.status) return
        if (next.status === 'available') {
          // Stays until dismissed: an update found at startup must not slip by unnoticed.
          toast.info(t('updates.available', { version: next.availableVersion ?? '' }), {
            id: 'update-available',
            duration: Infinity,
            closeButton: true,
            action: {
              label: t('updates.download'),
              onClick: () => void useUpdatesStore.getState().download()
            }
          })
        } else if (next.status === 'downloaded') {
          toast.dismiss('update-available')
          toast.success(t('updates.downloaded', { version: next.availableVersion ?? '' }), {
            id: 'update-downloaded',
            duration: Infinity,
            closeButton: true,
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
      className="bg-primary has-data-[variant=inset]:bg-primary h-svh min-h-0 overflow-hidden"
    >
      <AppSidebar />
      {/* The blue frame around the panel moves the window, like the title bar. */}
      <div
        data-slot="app-inset-frame"
        className="app-region-drag flex min-h-0 min-w-0 flex-1 flex-col py-3 pr-3 max-md:pl-3"
      >
        <SidebarInset className="app-region-no-drag min-h-0 min-w-0 flex-1 overflow-hidden rounded-2xl shadow-xs">
          <TitleBar />
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <Outlet />
          </div>
        </SidebarInset>
      </div>
      <CommandPalette />
      <NewProjectDialog />
      <RecoveryKeyDialog />
      <UnlockVaultDialog />
      <GoogleCalendarDialog />
      <AppTour />
    </SidebarProvider>
  )
}
