import { useEffect, useMemo } from 'react'
import { MinusIcon, PinIcon, PinOffIcon, StickyNoteIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useT } from '@/i18n'
import { notely } from '@/lib/notely-api'
import { cn } from '@/lib/utils'
import { useProjectsStore } from '@/stores/projects-store'
import { useSettingsStore } from '@/stores/settings-store'
import { QuickNoteComposer } from './quick-note-composer'

const controlClass =
  'app-region-no-drag text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring flex size-7 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-2'

/**
 * Content of the floating quick note window (route `/quick-note-window`, its own BrowserWindow):
 * a drag bar with pin / minimize / close and the quick note composer filling the rest. Notes are
 * saved to the same quick notes list as the Daily Tasks drawer.
 */
export function QuickNoteWindowPage(): React.JSX.Element {
  const t = useT()
  const projects = useProjectsStore((state) => state.projects)
  const loadProjects = useProjectsStore((state) => state.load)
  const onTop = useSettingsStore((state) => state.settings.window.quickNoteOnTop)

  useEffect(() => {
    void loadProjects()
  }, [loadProjects])

  // Theme and language changed in the main window.
  useEffect(
    () => notely.settings.onChanged((settings) => useSettingsStore.setState({ settings })),
    []
  )

  useEffect(() => {
    document.title = `${t('quickNotes.windowTitle')} · Notely`
  }, [t])

  const activeProjects = useMemo(
    () => projects.filter((project) => project.status !== 'archived'),
    [projects]
  )

  const togglePin = () => {
    const next = !onTop
    useSettingsStore.setState((state) => ({
      settings: { ...state.settings, window: { ...state.settings.window, quickNoteOnTop: next } }
    }))
    void notely.quickNotes.setWindowOnTop(next).catch(() => toast.error(t('settings.saveFailed')))
  }

  const pinLabel = onTop ? t('quickNotes.unpinWindow') : t('quickNotes.pinWindow')

  return (
    <div className="bg-background text-foreground flex h-dvh flex-col">
      <header className="app-region-drag flex h-10 shrink-0 items-center gap-2 border-b pr-1.5 pl-3 select-none">
        <StickyNoteIcon className="text-primary size-4 shrink-0" />
        <h1 className="min-w-0 flex-1 truncate text-sm font-medium">
          {t('quickNotes.windowTitle')}
        </h1>
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                aria-label={pinLabel}
                aria-pressed={onTop}
                onClick={togglePin}
                className={cn(controlClass, onTop && 'text-primary hover:text-primary')}
              />
            }
          >
            {onTop ? <PinIcon className="size-3.5" /> : <PinOffIcon className="size-3.5" />}
          </TooltipTrigger>
          <TooltipContent>{pinLabel}</TooltipContent>
        </Tooltip>
        <button
          type="button"
          aria-label={t('titlebar.minimize')}
          onClick={() => void notely.window.minimize()}
          className={controlClass}
        >
          <MinusIcon className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label={t('titlebar.close')}
          onClick={() => void notely.window.close()}
          className={cn(controlClass, 'hover:bg-destructive hover:text-white')}
        >
          <XIcon className="size-3.5" />
        </button>
      </header>
      <main className="flex min-h-0 flex-1 flex-col p-3">
        <QuickNoteComposer
          fill
          autoFocus
          projects={activeProjects}
          onCreated={() => toast.success(t('quickNotes.savedFromWindow'), { duration: 2000 })}
        />
      </main>
    </div>
  )
}
