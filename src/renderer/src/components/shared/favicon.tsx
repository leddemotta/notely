import { useState } from 'react'
import { GlobeIcon } from 'lucide-react'
import type { Bookmark } from '@shared/schemas/bookmarks'
import { cn } from '@/lib/utils'

export function Favicon({
  bookmark,
  size = 'default'
}: {
  bookmark: Pick<Bookmark, 'faviconUrl' | 'title'>
  size?: 'sm' | 'default'
}): React.JSX.Element {
  const [broken, setBroken] = useState(false)
  return (
    <div
      className={cn(
        'bg-muted flex shrink-0 items-center justify-center overflow-hidden rounded-md',
        size === 'sm' ? 'size-6' : 'size-8'
      )}
      aria-hidden
    >
      {bookmark.faviconUrl && !broken ? (
        <img
          src={bookmark.faviconUrl}
          alt=""
          className={size === 'sm' ? 'size-4' : 'size-5'}
          onError={() => setBroken(true)}
        />
      ) : (
        <GlobeIcon className={cn('text-muted-foreground', size === 'sm' ? 'size-3' : 'size-4')} />
      )}
    </div>
  )
}
