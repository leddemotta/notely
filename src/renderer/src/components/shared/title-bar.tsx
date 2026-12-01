import { useEffect, useState } from 'react'
import { CopyIcon, MinusIcon, SquareIcon, XIcon } from 'lucide-react'
import { TITLE_BAR_HEIGHT } from '@shared/constants/app'
import { SearchButton } from '@/components/shared/search-button'
import { useT } from '@/i18n'
import { notely } from '@/lib/notely-api'

/**
 * Integrated drag bar at the top of the inset content panel: the command palette trigger on the
 * left, discreet window controls on the right and a bottom border separating it from the page.
 */
export function TitleBar(): React.JSX.Element {
  const t = useT()
  const [isMaximized, setIsMaximized] = useState(false)

  useEffect(() => {
    void notely.window
      .getState()
      .then((state) => setIsMaximized(state.isMaximized))
      .catch(() => undefined)
    return notely.window.onStateChanged((state) => setIsMaximized(state.isMaximized))
  }, [])

  return (
    <header
      className="app-region-drag bg-background flex shrink-0 items-center justify-between gap-2 border-b px-2.5 py-2 select-none"
      style={{ height: TITLE_BAR_HEIGHT }}
    >
      <div className="app-region-no-drag flex min-w-0 items-center">
        <SearchButton />
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          aria-label={t('titlebar.minimize')}
          onClick={() => void notely.window.minimize()}
          className="app-region-no-drag text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring flex size-7 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-2"
        >
          <MinusIcon className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label={isMaximized ? t('titlebar.restore') : t('titlebar.maximize')}
          onClick={() => void notely.window.toggleMaximize()}
          className="app-region-no-drag text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring flex size-7 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-2"
        >
          {isMaximized ? (
            <CopyIcon className="size-3 -scale-x-100" />
          ) : (
            <SquareIcon className="size-3" />
          )}
        </button>
        <button
          type="button"
          aria-label={t('titlebar.close')}
          onClick={() => void notely.window.close()}
          className="app-region-no-drag text-muted-foreground hover:bg-destructive focus-visible:ring-ring flex size-7 items-center justify-center rounded-md transition-colors outline-none hover:text-white focus-visible:ring-2"
        >
          <XIcon className="size-3.5" />
        </button>
      </div>
    </header>
  )
}
