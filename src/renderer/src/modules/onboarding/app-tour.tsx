import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router'
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, SparklesIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useT } from '@/i18n'
import { measureTarget, placeCard, sameRect, type Rect } from '@/lib/tour-placement'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/settings-store'
import { useUiStore } from '@/stores/ui-store'
import { TOUR_STEPS } from './tour-steps'

const CARD_WIDTH = 340
const SPOT_PADDING = 6

/**
 * Guided tour of the interface. It opens by itself on the first run of a new install
 * (`general.tourCompleted` is false) and can be replayed from Settings › General.
 */
export function AppTour(): React.JSX.Element | null {
  const open = useUiStore((state) => state.tourOpen)
  const setOpen = useUiStore((state) => state.setTourOpen)
  const status = useSettingsStore((state) => state.status)
  const tourCompleted = useSettingsStore((state) => state.settings.general.tourCompleted)
  const autoStarted = useRef(false)

  useEffect(() => {
    if (status !== 'ready' || autoStarted.current) return
    autoStarted.current = true
    if (!tourCompleted) setOpen(true)
  }, [status, tourCompleted, setOpen])

  return open ? <TourOverlay onClose={() => setOpen(false)} /> : null
}

function TourOverlay({ onClose }: { onClose: () => void }): React.JSX.Element {
  const t = useT()
  const navigate = useNavigate()
  const location = useLocation()
  const update = useSettingsStore((state) => state.update)
  const [index, setIndex] = useState(0)
  const [rect, setRect] = useState<Rect | null>(null)
  const [cardSize, setCardSize] = useState({ width: CARD_WIDTH, height: 200 })
  const [viewport, setViewport] = useState({
    width: window.innerWidth,
    height: window.innerHeight
  })
  const cardRef = useRef<HTMLDivElement>(null)
  const primaryRef = useRef<HTMLButtonElement>(null)
  const titleId = useId()
  const bodyId = useId()

  const step = TOUR_STEPS[index]
  const isLast = index === TOUR_STEPS.length - 1

  const finish = useCallback(() => {
    void update({ general: { tourCompleted: true } })
    onClose()
  }, [update, onClose])

  useEffect(() => {
    if (step.route && location.pathname !== step.route) navigate(step.route)
  }, [step.route, location.pathname, navigate])

  // Follow the target while it appears, moves or resizes (route changes, window resizes).
  useEffect(() => {
    const tick = () => {
      const next = measureTarget(step.target)
      setRect((current) => (sameRect(current, next) ? current : next))
      setViewport((current) =>
        current.width === window.innerWidth && current.height === window.innerHeight
          ? current
          : { width: window.innerWidth, height: window.innerHeight }
      )
    }
    tick()
    const timer = window.setInterval(tick, 150)
    window.addEventListener('resize', tick)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('resize', tick)
    }
  }, [step.target])

  useLayoutEffect(() => {
    const card = cardRef.current
    if (!card) return
    const next = { width: card.offsetWidth, height: card.offsetHeight }
    setCardSize((current) =>
      current.width === next.width && current.height === next.height ? current : next
    )
  }, [index, t, viewport])

  useEffect(() => {
    primaryRef.current?.focus()
  }, [index])

  // The app behind the tour is out of reach for the mouse, the keyboard and screen readers.
  useEffect(() => {
    const root = document.getElementById('root')
    if (!root) return
    root.inert = true
    return () => {
      root.inert = false
    }
  }, [])

  const next = () => (isLast ? finish() : setIndex((value) => value + 1))
  const back = () => setIndex((value) => Math.max(0, value - 1))

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      finish()
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      next()
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      back()
    } else if (event.key === 'Tab') {
      // Keep the focus inside the tour card.
      const focusable = cardRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled)')
      if (!focusable || focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
  }

  // A step whose target is missing (e.g. the window is too narrow) shows the card centred.
  const target = step.target ? rect : null
  const position = placeCard(target, cardSize, viewport, step.placement)

  return createPortal(
    <div data-slot="app-tour" className="fixed inset-0 z-[60]" onKeyDown={onKeyDown}>
      {target ? (
        <div
          aria-hidden="true"
          className="ring-primary pointer-events-none fixed rounded-2xl ring-2 transition-all duration-200 ease-out"
          style={{
            top: target.top - SPOT_PADDING,
            left: target.left - SPOT_PADDING,
            width: target.width + SPOT_PADDING * 2,
            height: target.height + SPOT_PADDING * 2,
            boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.55)'
          }}
        />
      ) : (
        <div aria-hidden="true" className="fixed inset-0 bg-black/55" />
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        data-step={step.id}
        data-slot="tour-card"
        className="bg-popover text-popover-foreground ring-foreground/10 fixed flex flex-col gap-3 rounded-3xl p-5 text-sm shadow-xl ring-1 transition-[top,left] duration-200 ease-out"
        style={{ top: position.top, left: position.left, width: CARD_WIDTH }}
      >
        <div className="flex items-start gap-3">
          {!step.target && (
            <span className="bg-primary text-primary-foreground flex size-9 shrink-0 items-center justify-center rounded-2xl">
              <SparklesIcon className="size-4.5" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-muted-foreground text-xs tabular-nums">
              {t('tour.progress', { current: index + 1, total: TOUR_STEPS.length })}
            </p>
            <h2 id={titleId} className="font-heading mt-0.5 text-base font-semibold">
              {t(step.title)}
            </h2>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground -mt-1 -mr-2"
            aria-label={t('tour.skip')}
            onClick={finish}
          >
            <XIcon />
          </Button>
        </div>
        <p id={bodyId} className="text-muted-foreground leading-relaxed">
          {t(step.body)}
        </p>
        <div className="flex items-center gap-1" aria-hidden="true">
          {TOUR_STEPS.map((entry, position) => (
            <span
              key={entry.id}
              className={cn(
                'h-1.5 rounded-full transition-all',
                position === index ? 'bg-primary w-4' : 'bg-muted-foreground/30 w-1.5'
              )}
            />
          ))}
        </div>
        <div className="flex items-center gap-2 pt-1">
          {index === 0 ? (
            <Button variant="ghost" size="sm" onClick={finish}>
              {t('tour.skip')}
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={back}>
              <ArrowLeftIcon />
              {t('tour.back')}
            </Button>
          )}
          <div className="flex-1" />
          <Button ref={primaryRef} size="sm" onClick={next}>
            {isLast ? (
              <>
                <CheckIcon />
                {t('tour.finish')}
              </>
            ) : index === 0 ? (
              <>
                {t('tour.start')}
                <ArrowRightIcon />
              </>
            ) : (
              <>
                {t('tour.next')}
                <ArrowRightIcon />
              </>
            )}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  )
}
