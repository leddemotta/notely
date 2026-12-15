import type { TagColor } from '@shared/schemas/tags'

/** Dot and chip colours, readable in the light and dark themes. */
export const TAG_COLOR_CLASSES: Record<TagColor, { dot: string; chip: string }> = {
  red: { dot: 'bg-red-500', chip: 'bg-red-500/12 text-red-700 dark:text-red-300' },
  orange: { dot: 'bg-orange-500', chip: 'bg-orange-500/12 text-orange-700 dark:text-orange-300' },
  amber: { dot: 'bg-amber-500', chip: 'bg-amber-500/15 text-amber-800 dark:text-amber-300' },
  green: { dot: 'bg-green-500', chip: 'bg-green-500/12 text-green-700 dark:text-green-300' },
  teal: { dot: 'bg-teal-500', chip: 'bg-teal-500/12 text-teal-700 dark:text-teal-300' },
  blue: { dot: 'bg-blue-500', chip: 'bg-blue-500/12 text-blue-700 dark:text-blue-300' },
  violet: { dot: 'bg-violet-500', chip: 'bg-violet-500/12 text-violet-700 dark:text-violet-300' },
  pink: { dot: 'bg-pink-500', chip: 'bg-pink-500/12 text-pink-700 dark:text-pink-300' }
}
const NEUTRAL = { dot: 'bg-muted-foreground/60', chip: 'bg-muted text-muted-foreground' }

export function tagColorClasses(color: TagColor | null) {
  return color ? TAG_COLOR_CLASSES[color] : NEUTRAL
}
