/**
 * Pure helpers for the project Media tab: file classification by extension.
 * Shared by the main process (scanner) and the renderer (icons, filters).
 */

/**
 * Only real media is listed. Source code, text, data and package files (`.js`, `.md`, `.pak`,
 * `.zip`, …) belong to the software, not to the project's media, so they are left out.
 */
export const MEDIA_GROUPS = ['image', 'video', 'audio', 'pdf', 'document', 'design'] as const
export type MediaGroup = (typeof MEDIA_GROUPS)[number]

const EXTENSIONS: Record<MediaGroup, readonly string[]> = {
  image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'ico', 'tif', 'tiff', 'heic', 'heif'],
  video: ['mp4', 'mov', 'mkv', 'webm', 'avi', 'wmv', 'm4v', 'mpg', 'mpeg', 'flv', '3gp'],
  audio: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'oga', 'opus', 'm4a', 'wma', 'aiff', 'aif'],
  pdf: ['pdf'],
  /** Office documents and e-books; plain text, Markdown and CSV are not media. */
  document: ['doc', 'docx', 'odt', 'xls', 'xlsx', 'ods', 'ppt', 'pptx', 'odp', 'epub'],
  design: ['svg', 'psd', 'psb', 'ai', 'eps', 'fig', 'sketch', 'xd', 'afdesign', 'afphoto', 'indd']
}

const GROUP_BY_EXTENSION: ReadonlyMap<string, MediaGroup> = new Map(
  (Object.entries(EXTENSIONS) as Array<[MediaGroup, readonly string[]]>).flatMap(
    ([group, extensions]) => extensions.map((extension) => [extension, group] as const)
  )
)

/** Image formats Chromium can render in an `<img>`; only these get thumbnails. */
const THUMBNAIL_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'avif',
  'bmp',
  'ico',
  'svg'
])

/** Lower-case extension without the dot, or an empty string. */
export function fileExtension(name: string): string {
  const index = name.lastIndexOf('.')
  if (index <= 0 || index === name.length - 1) return ''
  return name.slice(index + 1).toLowerCase()
}

/** The media group of a file name, or null when the file is not media. */
export function classifyMediaFile(name: string): MediaGroup | null {
  return GROUP_BY_EXTENSION.get(fileExtension(name)) ?? null
}

export function hasThumbnail(name: string): boolean {
  return THUMBNAIL_EXTENSIONS.has(fileExtension(name))
}

/** Folders that are never scanned: tooling output and version control, not media. */
export const SKIPPED_DIRECTORIES = new Set([
  'node_modules',
  '.git',
  '.svn',
  '.hg',
  '.idea',
  '.vscode',
  '__pycache__',
  '$RECYCLE.BIN',
  'System Volume Information'
])
