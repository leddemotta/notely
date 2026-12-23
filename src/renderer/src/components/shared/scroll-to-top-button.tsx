import { useEffect, useState } from 'react'
import { ArrowUpIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface ScrollToTopButtonProps {
  /** The element that scrolls. The button sits over it (its parent must be `relative`). */
  target: React.RefObject<HTMLElement | null>
  label: string
  /** Scroll distance in pixels after which the button shows. */
  threshold?: number
  className?: string
}

/** Floating "back to top" button that appears once the target has scrolled down a little. */
export function ScrollToTopButton({
  target,
  label,
  threshold = 400,
  className
}: ScrollToTopButtonProps): React.JSX.Element | null {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const element = target.current
    if (!element) return
    const update = () => setVisible(element.scrollTop > threshold)
    update()
    element.addEventListener('scroll', update, { passive: true })
    return () => element.removeEventListener('scroll', update)
  }, [target, threshold])

  if (!visible) return null
  return (
    <Button
      type="button"
      size="icon"
      aria-label={label}
      title={label}
      className={cn('absolute right-6 bottom-5 z-20 rounded-full shadow-md', className)}
      onClick={() => {
        const element = target.current
        if (!element) return
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        element.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
      }}
    >
      <ArrowUpIcon />
    </Button>
  )
}
