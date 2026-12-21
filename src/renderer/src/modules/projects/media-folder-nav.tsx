import { Fragment } from 'react'
import { FolderIcon } from 'lucide-react'
import type { MediaSource } from '@shared/schemas/media'
import { mediaFolderTrail, type MediaFolder, type MediaLocation } from '@shared/utils/media'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { useT } from '@/i18n'

interface MediaFolderNavProps {
  /** Where the user is; null while every linked folder is shown. */
  location: MediaLocation | null
  /** The source of `location`. */
  source: MediaSource | undefined
  /** Folders one level below. */
  subfolders: MediaFolder[]
  onOpenFolder: (folder: string) => void
  onShowAll: () => void
}

/** Path of the open media folder and the folders inside it, one click each. */
export function MediaFolderNav({
  location,
  source,
  subfolders,
  onOpenFolder,
  onShowAll
}: MediaFolderNavProps): React.JSX.Element | null {
  const t = useT()
  if (!location && subfolders.length === 0) return null
  const trail = location
    ? [{ name: source?.name ?? '', folder: '' }, ...mediaFolderTrail(location.folder)]
    : []
  return (
    <div data-slot="media-folder-nav" className="flex flex-col gap-2">
      {location && (
        <Breadcrumb aria-label={t('media.folderPath')}>
          <BreadcrumbList className="gap-1.5 sm:gap-1.5">
            <BreadcrumbItem>
              <BreadcrumbLink render={<button type="button" onClick={onShowAll} />}>
                {t('media.allFolders')}
              </BreadcrumbLink>
            </BreadcrumbItem>
            {trail.map((step, index) => (
              <Fragment key={step.folder}>
                <BreadcrumbSeparator />
                <BreadcrumbItem className="min-w-0">
                  {index === trail.length - 1 ? (
                    <BreadcrumbPage className="max-w-64 truncate font-medium">
                      {step.name}
                    </BreadcrumbPage>
                  ) : (
                    <BreadcrumbLink
                      render={<button type="button" onClick={() => onOpenFolder(step.folder)} />}
                      className="max-w-64 truncate"
                    >
                      {step.name}
                    </BreadcrumbLink>
                  )}
                </BreadcrumbItem>
              </Fragment>
            ))}
          </BreadcrumbList>
        </Breadcrumb>
      )}
      {subfolders.length > 0 && (
        <div
          role="group"
          aria-label={t('media.subfolders')}
          className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto p-0.5"
        >
          {subfolders.map((entry) => (
            <Button
              key={entry.folder}
              size="sm"
              variant="outline"
              className="max-w-64"
              title={entry.name}
              onClick={() => onOpenFolder(entry.folder)}
            >
              <FolderIcon className="text-muted-foreground" />
              <span className="truncate">{entry.name}</span>
              <span className="text-muted-foreground text-xs tabular-nums">{entry.count}</span>
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
