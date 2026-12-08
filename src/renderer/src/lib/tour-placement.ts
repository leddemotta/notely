/** Geometry of the guided tour: where the highlighted element is and where the card goes. */

export type Placement = 'right' | 'bottom' | 'left' | 'top'

const GAP = 14
const MARGIN = 12

export interface Rect {
  top: number
  left: number
  width: number
  height: number
}

export const sameRect = (a: Rect | null, b: Rect | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.top === b.top &&
    a.left === b.left &&
    a.width === b.width &&
    a.height === b.height)

export function measureTarget(selector: string | undefined): Rect | null {
  if (!selector) return null
  const element = document.querySelector(selector)
  if (!element) return null
  const box = element.getBoundingClientRect()
  if (box.width === 0 && box.height === 0) return null
  return {
    top: Math.round(box.top),
    left: Math.round(box.left),
    width: Math.round(box.width),
    height: Math.round(box.height)
  }
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), Math.max(min, max))

/** Places the card next to the highlighted element, on the preferred side when it fits. */
export function placeCard(
  target: Rect | null,
  card: { width: number; height: number },
  viewport: { width: number; height: number },
  preferred: Placement = 'bottom'
): { top: number; left: number } {
  if (!target) {
    return {
      top: Math.max(MARGIN, (viewport.height - card.height) / 2),
      left: Math.max(MARGIN, (viewport.width - card.width) / 2)
    }
  }
  const space: Record<Placement, number> = {
    right: viewport.width - (target.left + target.width) - GAP - MARGIN,
    left: target.left - GAP - MARGIN,
    bottom: viewport.height - (target.top + target.height) - GAP - MARGIN,
    top: target.top - GAP - MARGIN
  }
  const fits = (side: Placement) =>
    side === 'left' || side === 'right' ? space[side] >= card.width : space[side] >= card.height
  const order: Placement[] = [preferred, 'bottom', 'right', 'top', 'left']
  const side = order.find(fits)
  const maxLeft = viewport.width - card.width - MARGIN
  const maxTop = viewport.height - card.height - MARGIN
  switch (side) {
    case 'right':
      return {
        left: target.left + target.width + GAP,
        top: clamp(target.top, MARGIN, maxTop)
      }
    case 'left':
      return { left: target.left - GAP - card.width, top: clamp(target.top, MARGIN, maxTop) }
    case 'bottom':
      return {
        top: target.top + target.height + GAP,
        left: clamp(target.left, MARGIN, maxLeft)
      }
    case 'top':
      return { top: target.top - GAP - card.height, left: clamp(target.left, MARGIN, maxLeft) }
    default:
      // Nothing fits around a large target (the board): float over its lower right corner.
      return { top: maxTop, left: maxLeft }
  }
}
