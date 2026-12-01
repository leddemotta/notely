import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

/** Small red counter (project tabs, sidebar menu); hidden when there is nothing to count. */
export function CountBadge({
  value,
  className
}: {
  value: number
  className?: string
}): React.JSX.Element | null {
  if (value <= 0) return null
  return (
    <Badge
      className={cn(
        'bg-destructive h-4 min-w-4 rounded-full px-1 text-[10px] leading-none font-semibold text-white tabular-nums dark:text-black',
        className
      )}
    >
      {value > 99 ? '99+' : value}
    </Badge>
  )
}
