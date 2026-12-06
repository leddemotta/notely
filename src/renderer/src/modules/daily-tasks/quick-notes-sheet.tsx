import { useEffect, useRef, useState } from 'react'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { useT } from '@/i18n'
import { useSettingsStore } from '@/stores/settings-store'
import { QuickNotesPanel } from './quick-notes-panel'

const MIN_WIDTH = 320
const MAX_WIDTH = 1600
/** Leave at least this much of the window visible to the left of the drawer. */
const WINDOW_MARGIN = 160
const KEY_STEP = 32

const clampWidth = (width: number) =>
  Math.round(
    Math.min(Math.max(width, MIN_WIDTH), Math.min(MAX_WIDTH, window.innerWidth - WINDOW_MARGIN))
  )

export interface QuickNotesSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  day: string
  dayLabel: string
}

/**
 * Quick notes in a drawer on the right of Daily Tasks. Drag its left edge (or focus it and use the
 * arrow keys) to change the width, which is saved in `appearance.quickNotesWidth`.
 */
export function QuickNotesSheet({
  open,
  onOpenChange,
  day,
  dayLabel
}: QuickNotesSheetProps): React.JSX.Element {
  const t = useT()
  const savedWidth = useSettingsStore((state) => state.settings.appearance.quickNotesWidth)
  const updateSettings = useSettingsStore((state) => state.update)
  const [width, setWidth] = useState(savedWidth)
  const dragging = useRef(false)

  useEffect(() => {
    if (!dragging.current) setWidth(savedWidth)
  }, [savedWidth])

  const save = (next: number) => {
    if (next !== savedWidth) void updateSettings({ appearance: { quickNotesWidth: next } })
  }

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    dragging.current = true
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragging.current) setWidth(clampWidth(window.innerWidth - event.clientX))
  }
  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return
    dragging.current = false
    event.currentTarget.releasePointerCapture(event.pointerId)
    save(clampWidth(window.innerWidth - event.clientX))
  }
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const delta = event.key === 'ArrowLeft' ? KEY_STEP : event.key === 'ArrowRight' ? -KEY_STEP : 0
    if (delta === 0) return
    event.preventDefault()
    const next = clampWidth(width + delta)
    setWidth(next)
    save(next)
  }

  const shown = open ? clampWidth(width) : width

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        data-slot="quick-notes-sheet"
        className="gap-0 p-0 data-[side=right]:sm:max-w-none"
        style={{ width: shown, maxWidth: `calc(100vw - ${WINDOW_MARGIN}px)` }}
      >
        <SheetTitle className="sr-only">{t('quickNotes.title')}</SheetTitle>
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={t('quickNotes.resize')}
          aria-valuenow={shown}
          aria-valuemin={MIN_WIDTH}
          aria-valuemax={MAX_WIDTH}
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
          title={t('quickNotes.resize')}
          className="group/resize focus-visible:ring-ring/50 absolute inset-y-0 -left-1.5 z-10 flex w-3 cursor-col-resize items-center justify-center outline-none focus-visible:ring-2"
        >
          <span className="bg-border group-hover/resize:bg-primary group-focus-visible/resize:bg-primary h-10 w-1 rounded-full transition-colors" />
        </div>
        <div className="scrollbar-primary min-h-0 flex-1 overflow-y-auto pt-2">
          <QuickNotesPanel day={day} dayLabel={dayLabel} />
        </div>
      </SheetContent>
    </Sheet>
  )
}
