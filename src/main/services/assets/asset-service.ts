import { promises as fs } from 'node:fs'
import { extname, join } from 'node:path'
import { LIMITS } from '@shared/constants/storage'
import { NotePaths } from '@main/services/notes/note-paths'
import { NoteService } from '@main/services/notes/note-service'
import { toSafeName, uniqueFileName } from '@main/utils/fs-names'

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
    private readonly notes: NoteService
  ) {}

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
    const absolute = this.paths.resolveFromNote(projectId, note.filePath, decodeURI(src))
    if (!absolute) return ''
    return this.paths.assetUrl(projectId, absolute)
  }
}
