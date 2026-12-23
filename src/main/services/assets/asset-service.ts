import { promises as fs } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { ASSET_PROTOCOL, LIMITS } from '@shared/constants/storage'
import { isVideoFile, MAX_NOTE_VIDEO_BYTES } from '@shared/utils/note-video'
import type { MediaService } from '@main/services/media/media-service'
import { NotePaths } from '@main/services/notes/note-paths'
import { NoteService } from '@main/services/notes/note-service'
import { isSafeLocalPath } from '@main/services/storage/data-paths'
import { toSafeName, uniqueFileName } from '@main/utils/fs-names'

/** A video placed in a note: what to write in the Markdown and what the player loads now. */
export interface NoteVideoAsset {
  markdownPath: string
  displayUrl: string
  /** Title for the Markdown (the file name without its extension). */
  title: string
  /** True when the file stays in a linked media folder instead of being copied. */
  linked: boolean
}

function mediaUrl(sourceId: string, relativePath: string): string {
  const path = relativePath.split('/').map(encodeURIComponent).join('/')
  return `${ASSET_PROTOCOL}://media/${sourceId}/${path}`
}

const IMAGE_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.svg',
  '.bmp',
  '.avif'
])
const MIME_EXTENSIONS: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
  'image/bmp': '.bmp',
  'image/avif': '.avif'
}

/**
 * Stores images dropped or pasted into the editor under `projects/{id}/assets/` and resolves
 * Markdown image paths to URLs the renderer can display through the asset protocol.
 */
export class AssetService {
  constructor(
    private readonly paths: NotePaths,
    private readonly notes: NoteService,
    /** Linked media folders: a video inside one is embedded in place, not copied. */
    private readonly media?: Pick<MediaService, 'locate' | 'resolvePreviewPath'>
  ) {}

  /**
   * Puts a video file into a note. A file inside one of the project's linked media folders stays
   * where it is (the Markdown gets its `file:` URL); any other file is copied into the project's
   * `assets/`, like images. Only playable video files are accepted.
   */
  async importVideo(input: {
    projectId: string
    noteId: string
    sourcePath: string
  }): Promise<NoteVideoAsset> {
    const note = this.notes.getRow(input.noteId)
    if (note.projectId !== input.projectId) throw new Error('Note does not belong to the project')
    const source = input.sourcePath
    if (!isSafeLocalPath(source) || !isVideoFile(source)) throw new Error('Unsupported video type')
    const stat = await fs.stat(source).catch(() => null)
    if (!stat?.isFile()) throw new Error('Video file not found')
    if (stat.size === 0) throw new Error('Empty file')
    const title = basename(source).replace(/\.[^.]+$/, '')

    const linked = this.media?.locate(input.projectId, source)
    if (linked) {
      return {
        markdownPath: pathToFileURL(source).href,
        displayUrl: mediaUrl(linked.sourceId, linked.relativePath),
        title,
        linked: true
      }
    }

    if (stat.size > MAX_NOTE_VIDEO_BYTES) throw new Error('Video is too large')
    const assetsDir = this.paths.projectSubdir(input.projectId, 'assets')
    await fs.mkdir(assetsDir, { recursive: true })
    const extension = extname(source).toLowerCase()
    const stem = toSafeName(title, 'video').replace(/\s+/g, '-')
    const fileName = await uniqueFileName(assetsDir, `${stem}${extension}`)
    const absolute = join(assetsDir, fileName)
    await fs.copyFile(source, absolute)
    return {
      markdownPath: this.paths.relativeFromNote(input.projectId, note.filePath, absolute),
      displayUrl: this.paths.assetUrl(input.projectId, absolute),
      title,
      linked: false
    }
  }

  async saveImage(input: {
    projectId: string
    noteId: string
    fileName: string
    mimeType: string
    dataBase64: string
  }): Promise<{ markdownPath: string; displayUrl: string }> {
    const note = this.notes.getRow(input.noteId)
    if (note.projectId !== input.projectId) throw new Error('Note does not belong to the project')
    const bytes = Buffer.from(input.dataBase64, 'base64')
    if (bytes.byteLength === 0) throw new Error('Empty file')
    if (bytes.byteLength > LIMITS.assetBytes) throw new Error('Image is too large')

    let extension = extname(input.fileName).toLowerCase()
    if (!IMAGE_EXTENSIONS.has(extension)) extension = MIME_EXTENSIONS[input.mimeType] ?? ''
    if (!IMAGE_EXTENSIONS.has(extension)) throw new Error('Unsupported image type')

    const assetsDir = this.paths.projectSubdir(input.projectId, 'assets')
    await fs.mkdir(assetsDir, { recursive: true })
    const stem = toSafeName(input.fileName.replace(/\.[^.]+$/, ''), 'image').replace(/\s+/g, '-')
    const fileName = await uniqueFileName(assetsDir, `${stem}${extension}`)
    const absolute = join(assetsDir, fileName)
    await fs.writeFile(absolute, bytes)

    return {
      markdownPath: this.paths.relativeFromNote(input.projectId, note.filePath, absolute),
      displayUrl: this.paths.assetUrl(input.projectId, absolute)
    }
  }

  /** Maps a `src` as written in Markdown to something the renderer can load. */
  resolve(projectId: string, noteId: string, src: string): string {
    if (/^(https?:|data:|blob:|notely-asset:)/i.test(src)) return src
    const note = this.notes.getRow(noteId)
    if (note.projectId !== projectId) throw new Error('Note does not belong to the project')
    if (/^file:/i.test(src)) return this.resolveLinkedFile(projectId, src)
    const absolute = this.paths.resolveFromNote(projectId, note.filePath, decodeURI(src))
    if (!absolute) return ''
    return this.paths.assetUrl(projectId, absolute)
  }

  /**
   * A `file:` URL is shown only when it points into one of this project's linked media folders
   * (and is a previewable file there); anything else on the disk stays unreachable.
   */
  private resolveLinkedFile(projectId: string, src: string): string {
    let absolute: string
    try {
      absolute = fileURLToPath(src)
    } catch {
      return ''
    }
    const linked = this.media?.locate(projectId, absolute)
    if (!linked || !this.media?.resolvePreviewPath(linked.sourceId, linked.relativePath)) return ''
    return mediaUrl(linked.sourceId, linked.relativePath)
  }
}
