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

/** What the in-app viewer can show for a file (Chromium-playable videos, PDFs through pdf.js). */
export type MediaPreview = 'image' | 'video' | 'pdf'

/** Containers Chromium plays natively; `.mov` works when it holds H.264 (the common case). */
const PREVIEW_VIDEO_EXTENSIONS = new Set(['mp4', 'm4v', 'webm', 'mov', 'ogv'])

export function mediaPreviewKind(name: string): MediaPreview | null {
  const extension = fileExtension(name)
  if (THUMBNAIL_EXTENSIONS.has(extension)) return 'image'
  if (PREVIEW_VIDEO_EXTENSIONS.has(extension)) return 'video'
  if (extension === 'pdf') return 'pdf'
  return null
}

const PREVIEW_CONTENT_TYPES: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/mp4',
  ogv: 'video/ogg',
  pdf: 'application/pdf'
}

/** Content type the asset protocol sends for a previewable video or PDF (images are sniffed). */
export function previewContentType(name: string): string | null {
  return PREVIEW_CONTENT_TYPES[fileExtension(name)] ?? null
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

/** Characters Windows refuses in file names (control characters are checked separately). */
const INVALID_FILE_NAME_CHARS = /[<>:"/\\|?*]/
const hasControlCharacter = (name: string) => [...name].some((ch) => ch.charCodeAt(0) < 32)

/** Windows reserves these device names whatever the extension. */
const RESERVED_FILE_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i

/** A single file name (no folders) that Windows and NTFS accept. */
export function isValidFileName(name: string): boolean {
  if (name.length === 0 || name.length > 255) return false
  if (name === '.' || name === '..') return false
  if (INVALID_FILE_NAME_CHARS.test(name) || hasControlCharacter(name)) return false
  if (RESERVED_FILE_NAMES.test(name)) return false
  // Explorer silently drops trailing dots and spaces, which would make the name ambiguous.
  return !/[. ]$/.test(name)
}

export type SequenceNumberPosition = 'suffix' | 'prefix'

export interface SequentialNameOptions {
  /** Text shared by every file, e.g. "Trip to Rio". */
  baseName: string
  /** Original file names; the extension of each one is kept. */
  fileNames: readonly string[]
  /** First number of the sequence (default 1). */
  start?: number
  /** Where the number goes relative to the base name (default after it). */
  position?: SequenceNumberPosition
  /** Separator between the base name and the number (default "-"). */
  separator?: string
}

/**
 * New names for a batch rename: `<base><sep><number>.<ext>` (or the number first), numbers
 * zero-padded to the width of the largest one (at least two digits). A single file gets the base
 * name alone, since a sequence number would not tell it apart from anything.
 */
export function buildSequentialNames(options: SequentialNameOptions): string[] {
  const base = options.baseName.trim()
  const start = Math.max(0, Math.floor(options.start ?? 1))
  const position = options.position ?? 'suffix'
  const separator = options.separator ?? '-'
  const count = options.fileNames.length
  const width = Math.max(2, String(start + Math.max(count - 1, 0)).length)
  return options.fileNames.map((fileName, index) => {
    const extension = fileExtension(fileName)
    const suffix = extension ? `.${extension}` : ''
    if (count === 1) return `${base}${suffix}`
    const number = String(start + index).padStart(width, '0')
    const stem =
      position === 'prefix' ? `${number}${separator}${base}` : `${base}${separator}${number}`
    return `${stem}${suffix}`
  })
}

/** A place in the linked media: a source and one of its sub-folders (`''` is the source itself). */
export interface MediaLocation {
  sourceId: string
  /** Path relative to the source, with `/` separators and no trailing one. */
  folder: string
}

/** The part of a scanned file that says where it is. */
interface LocatedFile {
  sourceId: string
  relativePath: string
}

/** True for files directly in the location and in any folder below it. */
export function isInMediaLocation(file: LocatedFile, location: MediaLocation): boolean {
  if (file.sourceId !== location.sourceId) return false
  return location.folder === '' || file.relativePath.startsWith(`${location.folder}/`)
}

export interface MediaFolder {
  name: string
  /** Path relative to the source, ready to be used as a `MediaLocation` folder. */
  folder: string
  /** Files in it, deeper folders included. */
  count: number
}

/** The folders right below a location that hold files at any depth, A to Z ("2" before "10"). */
export function mediaSubfolders(
  files: readonly LocatedFile[],
  location: MediaLocation
): MediaFolder[] {
  const prefix = location.folder === '' ? '' : `${location.folder}/`
  const counts = new Map<string, number>()
  for (const file of files) {
    if (!isInMediaLocation(file, location)) continue
    const rest = file.relativePath.slice(prefix.length)
    const slash = rest.indexOf('/')
    if (slash <= 0) continue
    const name = rest.slice(0, slash)
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return [...counts]
    .map(([name, count]) => ({ name, folder: `${prefix}${name}`, count }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }))
}

/** The path to a folder, one step per level: `a/b` gives `a` then `a/b`. */
export function mediaFolderTrail(folder: string): Array<{ name: string; folder: string }> {
  if (folder === '') return []
  const names = folder.split('/')
  return names.map((name, index) => ({ name, folder: names.slice(0, index + 1).join('/') }))
}
