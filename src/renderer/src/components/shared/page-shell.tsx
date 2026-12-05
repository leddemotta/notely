import { cn } from '@/lib/utils'

interface PageShellProps {
  title: string
  description?: string
  /** Shown before the title block (e.g. a progress ring). */
  leading?: React.ReactNode
  /** Muted text right after the title, on the same line (e.g. the full date). */
  titleAddon?: React.ReactNode
  actions?: React.ReactNode
  /** Optional toolbar rendered below the header (filters, search, view switches). */
  toolbar?: React.ReactNode
  children: React.ReactNode
  className?: string
  /** When false the content area does not scroll (for pages that manage their own panels). */
  scroll?: boolean
  /** Tighter header for pages that are mostly workspace (e.g. the notes editor). */
  compact?: boolean
}

export function PageShell({
  title,
  description,
  leading,
  titleAddon,
  actions,
  toolbar,
  children,
  className,
  scroll = true,
  compact = false
}: PageShellProps): React.JSX.Element {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        data-slot="page-header"
        className={cn(
          'flex shrink-0 flex-col border-b',
          compact ? 'gap-2 px-4 pt-2 pb-2' : 'gap-3 px-6 pt-4 pb-4'
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            {leading}
            <div className="min-w-0">
              <h1
                className={cn(
                  'font-heading truncate font-semibold tracking-tight',
                  compact ? 'text-base' : 'text-xl'
                )}
              >
                {title}
                {titleAddon && (
                  <span className="text-muted-foreground ml-2 font-sans text-sm font-normal tracking-normal">
                    {titleAddon}
                  </span>
                )}
              </h1>
              {description && <p className="text-muted-foreground mt-0.5 text-sm">{description}</p>}
            </div>
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
        {toolbar && <div className="flex flex-wrap items-center gap-2">{toolbar}</div>}
      </div>
      <div
        data-slot="page-content"
        className={cn('min-h-0 flex-1', scroll && 'overflow-y-auto', className)}
      >
        {children}
      </div>
    </div>
  )
}

export function PageSection({
  title,
  description,
  children,
  className
}: {
  title?: string
  description?: string
  children: React.ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <section data-slot="page-section" className={cn('px-6 py-5', className)}>
      {(title || description) && (
        <div className="mb-3">
          {title && <h2 className="font-heading text-sm font-semibold">{title}</h2>}
          {description && <p className="text-muted-foreground text-sm">{description}</p>}
        </div>
      )}
      {children}
    </section>
  )
}
