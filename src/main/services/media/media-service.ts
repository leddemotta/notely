import { randomUUID } from 'node:crypto'
import { promises as fs, type Dirent } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import type { MediaSource as MediaSourceRow } from '@main/database/schemas'
import type { MediaRepository } from '@main/repositories/media-repository'
import type { ProjectRepository } from '@main/repositories/project-repository'
import { isInsideDirectory, isSafeLocalPath } from '@main/services/storage/data-paths'
import { logger } from '@main/utils/logger'
import {
  MEDIA_SCAN_LIMITS,
  type MediaFile,
  type MediaFileRef,
  type MediaScanResult,
  type MediaSource,
  type MediaSourceKind,
  type RenameMediaFileItem,
  type RenameMediaFilesResult,
  type UpdateMediaSourceInput
} from '@shared/schemas/media'
import {
  classifyMediaFile,
  fileExtension,
  hasThumbnail,
  mediaPreviewKind,
  isValidFileName,
  SKIPPED_DIRECTORIES
} from '@shared/utils/media'

export type MediaErrorCode =
  'PROJECT_NOT_FOUND' | 'SOURCE_NOT_FOUND' | 'INVALID_PATH' | 'FILE_NOT_FOUND'

export class MediaError extends Error {
  constructor(
    readonly code: MediaErrorCode,
    message: string
  ) {
    super(message)
    this.name = 'MediaError'
  }
}

/**
 * Media sources are folders (or files) anywhere on the local disk that belong to a project. Notely
 * stores the absolute path only and lists the files on demand; nothing is copied, moved or
 * indexed. Every path handed back by the renderer is re-resolved against its source, so the
 * renderer can never make the main process open an arbitrary file.
 */
export class MediaService {
  constructor(
    private readonly sources: MediaRepository,
    private readonly projects: ProjectRepository
  ) {}

  async listSources(projectId: string): Promise<MediaSource[]> {
    this.requireProject(projectId)
    return Promise.all(this.sources.listByProject(projectId).map((row) => this.toSource(row)))
  }

  async getSource(id: string): Promise<MediaSource> {
    const row = this.sources.get(id)
    if (!row) throw new MediaError('SOURCE_NOT_FOUND', 'Media source not found')
    return this.toSource(row)
  }

  /** Links the given absolute paths. Paths already linked to the project are skipped. */
  async addSources(
    projectId: string,
    kind: MediaSourceKind,
    paths: readonly string[]
  ): Promise<MediaSource[]> {
    this.requireProject(projectId)
    const created: MediaSource[] = []
    for (const raw of paths) {
      const path = normalizePath(raw)
      if (!isSafeLocalPath(path)) throw new MediaError('INVALID_PATH', `Unsupported path: ${raw}`)
      const stat = await fs.stat(path).catch(() => null)
      if (!stat) throw new MediaError('INVALID_PATH', `Path not found: ${raw}`)
      if (kind === 'folder' ? !stat.isDirectory() : !stat.isFile()) {
        throw new MediaError('INVALID_PATH', `Expected a ${kind}: ${raw}`)
      }
      if (this.sources.findByPath(projectId, path)) continue
      const row = this.sources.insert({
        id: randomUUID(),
        projectId,
        path,
        label: null,
        kind,
        recursive: kind === 'folder',
        sortOrder: this.sources.nextSortOrder(projectId)
      })
      created.push(await this.toSource(row))
    }
    if (created.length > 0) {
      logger.info('Media sources linked', { projectId, count: created.length })
    }
    return created
  }

  async updateSource(input: UpdateMediaSourceInput): Promise<MediaSource> {
    const row = this.sources.update(input.id, {
      label: input.patch.label,
      recursive: input.patch.recursive
    })
    if (!row) throw new MediaError('SOURCE_NOT_FOUND', 'Media source not found')
    return this.toSource(row)
  }

  removeSource(id: string): void {
    if (!this.sources.get(id)) throw new MediaError('SOURCE_NOT_FOUND', 'Media source not found')
    this.sources.delete(id)
  }

  /** Lists the files of every source of the project, classified by extension. */
  async scan(projectId: string): Promise<MediaScanResult> {
    const sources = await this.listSources(projectId)
    const files: MediaFile[] = []
    let truncated = false
    for (const source of sources) {
      if (!source.exists) continue
      const budget = MEDIA_SCAN_LIMITS.maxFiles - files.length
      if (budget <= 0) {
        truncated = true
        break
      }
      const result = await scanSource(source, budget)
      files.push(...result.files)
      truncated ||= result.truncated
    }
    // Newest first; the renderer groups by type and keeps this order inside each group.
    files.sort(
      (a, b) =>
        b.modifiedAt - a.modifiedAt ||
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    )
    return { sources, files, truncated, scannedAt: Date.now() }
  }

  /**
   * Absolute path of a scanned file. The relative path must stay inside the source folder (or be
   * empty for a file source) and the file must still exist.
   */
  async resolveFile(ref: MediaFileRef): Promise<string> {
    const row = this.sources.get(ref.sourceId)
    if (!row) throw new MediaError('SOURCE_NOT_FOUND', 'Media source not found')
    const absolute = resolveInsideSource(row, ref.relativePath)
    if (!absolute) throw new MediaError('INVALID_PATH', 'File is outside its media source')
    const stat = await fs.stat(absolute).catch(() => null)
    if (!stat || !stat.isFile()) throw new MediaError('FILE_NOT_FOUND', 'File not found')
    return absolute
  }

  /**
   * Renames files in place (same folder, new name). Every path is re-resolved against its source,
   * names are checked against Windows rules and an existing file is never overwritten; failures
   * are reported per file so one bad name does not stop the batch. A single-file source keeps
   * pointing at the renamed file.
   */
  async renameFiles(items: readonly RenameMediaFileItem[]): Promise<RenameMediaFilesResult> {
    const result: RenameMediaFilesResult = { renamed: 0, failed: [] }
    const fail = (
      item: RenameMediaFileItem,
      reason: RenameMediaFilesResult['failed'][number]['reason']
    ) => result.failed.push({ ref: item.ref, newName: item.newName, reason })
    for (const item of items) {
      if (!isValidFileName(item.newName)) {
        fail(item, 'INVALID_NAME')
        continue
      }
      const row = this.sources.get(item.ref.sourceId)
      const absolute = row ? resolveInsideSource(row, item.ref.relativePath) : null
      if (!row || !absolute) {
        fail(item, 'NOT_FOUND')
        continue
      }
      const stat = await fs.stat(absolute).catch(() => null)
      if (!stat || !stat.isFile()) {
        fail(item, 'NOT_FOUND')
        continue
      }
      const target = join(dirname(absolute), item.newName)
      if (target === absolute) {
        result.renamed += 1
        continue
      }
      // Windows paths are case-insensitive: a case-only change must not read as "already exists".
      const caseChange = target.toLowerCase() === absolute.toLowerCase()
      if (!caseChange && (await fs.stat(target).catch(() => null))) {
        fail(item, 'TARGET_EXISTS')
        continue
      }
      try {
        await fs.rename(absolute, target)
        if (row.kind === 'file') this.sources.update(row.id, { path: target })
        result.renamed += 1
      } catch (error) {
        logger.warn('Media rename failed', { error: String(error) })
        fail(item, 'FAILED')
      }
    }
    if (result.renamed > 0) logger.info('Media files renamed', { count: result.renamed })
    return result
  }

  /**
   * The project's linked source that contains `absolute`, with the path inside it (`/`
   * separators, '' for a single-file source), or null when the file is in none of them. Used to
   * embed a linked video in a note without copying it.
   */
  locate(projectId: string, absolute: string): { sourceId: string; relativePath: string } | null {
    const target = resolve(absolute)
    for (const row of this.sources.listByProject(projectId)) {
      if (row.kind === 'file') {
        if (resolve(row.path).toLowerCase() === target.toLowerCase()) {
          return { sourceId: row.id, relativePath: '' }
        }
        continue
      }
      if (!isInsideDirectory(row.path, target) || resolve(row.path) === target) continue
      return {
        sourceId: row.id,
        relativePath: relative(resolve(row.path), target).split(sep).join('/')
      }
    }
    return null
  }

  /**
   * Synchronous variant for the asset protocol; only files the in-app viewer can show (images,
   * playable videos, PDFs) are ever served, never documents or design files.
   */
  resolvePreviewPath(sourceId: string, relativePath: string): string | null {
    const row = this.sources.get(sourceId)
    if (!row) return null
    const absolute = resolveInsideSource(row, relativePath)
    if (!absolute || !mediaPreviewKind(absolute)) return null
    return absolute
  }

  private requireProject(projectId: string): void {
    if (!this.projects.get(projectId)) {
      throw new MediaError('PROJECT_NOT_FOUND', 'Project not found')
    }
  }

  private async toSource(row: MediaSourceRow): Promise<MediaSource> {
    const stat = await fs.stat(row.path).catch(() => null)
    const exists = stat ? (row.kind === 'folder' ? stat.isDirectory() : stat.isFile()) : false
    return {
      id: row.id,
      projectId: row.projectId,
      path: row.path,
      name: row.label ?? basename(row.path),
      label: row.label,
      kind: row.kind,
      recursive: row.recursive,
      exists,
      sortOrder: row.sortOrder,
      createdAt: row.createdAt.getTime(),
      updatedAt: row.updatedAt.getTime()
    }
  }
}

/** Absolute, normalized, without a trailing separator (except a bare drive root). */
export function normalizePath(path: string): string {
  const resolved = resolve(path.trim())
  return resolved.length > 3 && resolved.endsWith(sep) ? resolved.slice(0, -1) : resolved
}

function resolveInsideSource(
  source: Pick<MediaSourceRow, 'path' | 'kind'>,
  relativePath: string
): string | null {
  if (relativePath.includes('\0')) return null
  if (source.kind === 'file') return relativePath === '' ? source.path : null
  if (relativePath === '' || relativePath.startsWith('/') || /^[a-zA-Z]:/.test(relativePath)) {
    return null
  }
  const absolute = resolve(source.path, ...relativePath.split('/'))
  if (absolute === resolve(source.path)) return null
  return isInsideDirectory(source.path, absolute) ? absolute : null
}

async function scanSource(
  source: MediaSource,
  budget: number
): Promise<{ files: MediaFile[]; truncated: boolean }> {
  const files: MediaFile[] = []
  if (source.kind === 'file') {
    const stat = await fs.stat(source.path).catch(() => null)
    const file = stat?.isFile() ? toMediaFile(source.id, '', basename(source.path), stat) : null
    if (file) files.push(file)
    return { files, truncated: false }
  }
  let truncated = false
  const walk = async (directory: string, depth: number): Promise<void> => {
    if (truncated) return
    let entries: Dirent[]
    try {
      entries = await fs.readdir(directory, { withFileTypes: true })
    } catch (error) {
      logger.debug('Media folder skipped', { directory, error: String(error) })
      return
    }
    for (const entry of entries) {
      if (files.length >= budget) {
        truncated = true
        return
      }
      if (entry.name.startsWith('.')) continue
      const absolute = join(directory, entry.name)
      if (entry.isDirectory()) {
        const descend =
          source.recursive &&
          depth < MEDIA_SCAN_LIMITS.maxDepth &&
          !SKIPPED_DIRECTORIES.has(entry.name)
        if (descend) await walk(absolute, depth + 1)
        continue
      }
      // Symbolic links and junctions are never followed; non-media files are not listed.
      if (!entry.isFile() || classifyMediaFile(entry.name) === null) continue
      const stat = await fs.stat(absolute).catch(() => null)
      if (!stat) continue
      const relativePath = relative(source.path, absolute).split(sep).join('/')
      const file = toMediaFile(source.id, relativePath, entry.name, stat)
      if (file) files.push(file)
    }
  }
  await walk(source.path, 0)
  return { files, truncated }
}

function toMediaFile(
  sourceId: string,
  relativePath: string,
  name: string,
  stat: { size: number; mtimeMs: number }
): MediaFile | null {
  const group = classifyMediaFile(name)
  if (!group) return null
  return {
    sourceId,
    relativePath,
    name,
    extension: fileExtension(name),
    group,
    sizeBytes: stat.size,
    modifiedAt: Math.round(stat.mtimeMs),
    thumbnail: hasThumbnail(name),
    preview: mediaPreviewKind(name)
  }
}
