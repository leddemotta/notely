import { promises as fs } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { NOTE_FILE_EXTENSION } from '@shared/constants/storage'
import type {
  Note,
  NoteContent,
  NoteSearchHit,
  NoteTree,
  SaveNoteResult
} from '@shared/schemas/notes'
import type { Note as NoteRow } from '@main/database/schemas'
import { FolderRepository } from '@main/repositories/folder-repository'
import { NoteRepository } from '@main/repositories/note-repository'
import { FolderService } from '@main/services/notes/folder-service'
import { NoteHistoryService, type VersionReason } from '@main/services/notes/note-history-service'
import { NotePaths } from '@main/services/notes/note-paths'
import { isInsideDirectory } from '@main/services/storage/data-paths'
import { writeFileAtomic } from '@main/utils/atomic-file'
import { sha256 } from '@main/utils/hash'
import { exists, joinPosix, toPosix, toSafeName, uniqueFileName } from '@main/utils/fs-names'
import { movePath } from '@main/utils/move-path'
import { logger } from '@main/utils/logger'

export class NoteError extends Error {
  constructor(
    readonly code: 'NOT_FOUND' | 'FILE_MISSING' | 'INVALID',
    message: string
  ) {
    super(message)
    this.name = 'NoteError'
  }
}

/** Tracks files written by Notely itself so the watcher can ignore the resulting events. */
export class RecentWrites {
  private readonly entries = new Map<string, number>()
  mark(absolutePath: string): void {
    this.entries.set(resolve(absolutePath).toLowerCase(), Date.now())
  }
  wasRecent(absolutePath: string, windowMs = 2500): boolean {
    const at = this.entries.get(resolve(absolutePath).toLowerCase())
    return at !== undefined && Date.now() - at < windowMs
  }
}

const MARKDOWN_LINK = /(!?\[[^\]]*\]\()([^)\s]+)(\s*(?:"[^"]*")?\))/g

export class NoteService {
  readonly recentWrites = new RecentWrites()

  constructor(
    private readonly notes: NoteRepository,
    private readonly folders: FolderRepository,
    private readonly folderService: FolderService,
    private readonly history: NoteHistoryService,
    private readonly paths: NotePaths
  ) {}

  // ---- Queries ----

  tree(projectId: string): NoteTree {
    return {
      folders: this.folderService.list(projectId),
      notes: this.notes.listByProject(projectId, false).map(toDto)
    }
  }

  listDeleted(projectId: string): Note[] {
    return this.notes.listByProject(projectId, true).map(toDto)
  }

  get(id: string): Note | null {
    const row = this.notes.get(id)
    return row ? toDto(row) : null
  }

  getRow(id: string): NoteRow {
    const row = this.notes.get(id)
    if (!row) throw new NoteError('NOT_FOUND', `Note ${id} not found`)
    return row
  }

  findByPath(projectId: string, filePath: string): Note | null {
    const row = this.notes.findByPath(projectId, filePath)
    return row ? toDto(row) : null
  }

  search(projectId: string, query: string, limit: number): NoteSearchHit[] {
    return this.notes.search(projectId, query, limit)
  }

  // ---- Creation and metadata ----

  async create(input: {
    projectId: string
    folderId: string | null
    title: string
    content: string
    reason?: VersionReason
  }): Promise<Note> {
    const allFolders = this.folders.listByProject(input.projectId)
    if (input.folderId && !allFolders.some((folder) => folder.id === input.folderId)) {
      throw new NoteError('NOT_FOUND', 'Folder not found')
    }
    const directory = this.paths.folderAbsolutePath(input.projectId, input.folderId, allFolders)
    await fs.mkdir(directory, { recursive: true })
    const fileName = await uniqueFileName(
      directory,
      `${toSafeName(input.title)}${NOTE_FILE_EXTENSION}`
    )
    const absolute = join(directory, fileName)
    await this.writeContent(absolute, input.content)
    const filePath = joinPosix(this.paths.folderRelativePath(input.folderId, allFolders), fileName)
    const row = this.notes.insert({
      id: randomUUID(),
      projectId: input.projectId,
      folderId: input.folderId,
      title: input.title,
      filePath,
      contentHash: sha256(input.content),
      sortOrder: this.notes.nextSortOrder(input.projectId)
    })
    this.notes.upsertSearchIndex(row.id, row.projectId, row.title, input.content)
    if (input.reason && input.reason !== 'autosave') {
      await this.history.snapshot(row.id, input.content, input.reason)
    }
    return toDto(row)
  }

  async update(
    id: string,
    patch: { title?: string; folderId?: string | null; isFavorite?: boolean; isPinned?: boolean }
  ): Promise<Note> {
    let row = this.getRow(id)
    if (row.deletedAt) throw new NoteError('INVALID', 'Cannot modify a deleted note')

    const wantsMove = patch.folderId !== undefined && patch.folderId !== row.folderId
    const wantsRename = patch.title !== undefined && patch.title !== row.title
    if (wantsMove || wantsRename) {
      row = await this.relocate(
        row,
        patch.folderId !== undefined ? patch.folderId : row.folderId,
        patch.title ?? row.title
      )
    }
    const meta: Partial<Pick<NoteRow, 'isFavorite' | 'isPinned'>> = {}
    if (patch.isFavorite !== undefined) meta.isFavorite = patch.isFavorite
    if (patch.isPinned !== undefined) meta.isPinned = patch.isPinned
    if (Object.keys(meta).length > 0) row = this.notes.update(id, meta)!
    return toDto(row)
  }

  reorder(projectId: string, orderedIds: string[]): void {
    const known = new Set(this.notes.listByProject(projectId, false).map((note) => note.id))
    this.notes.setOrders(orderedIds.filter((id) => known.has(id)))
  }

  async duplicate(id: string): Promise<Note> {
    const row = this.getRow(id)
    const { content } = await this.read(id)
    return this.create({
      projectId: row.projectId,
      folderId: row.folderId,
      title: `${row.title} (copy)`,
      content
    })
  }

  // ---- Content ----

  async read(id: string): Promise<NoteContent> {
    const row = this.getRow(id)
    const absolute = this.absolutePath(row)
    let stat
    try {
      stat = await fs.stat(absolute)
    } catch {
      throw new NoteError('FILE_MISSING', 'The note file is missing on disk')
    }
    const content = await fs.readFile(absolute, 'utf8')
    const hash = sha256(content)
    if (hash !== row.contentHash) {
      // The file changed outside Notely; adopt the disk version as the new baseline.
      this.notes.update(id, { contentHash: hash })
      this.notes.upsertSearchIndex(row.id, row.projectId, row.title, content)
    }
    return { id, content, hash, modifiedAt: Math.round(stat.mtimeMs), sizeBytes: stat.size }
  }

  async save(input: {
    id: string
    content: string
    baseHash: string | null
    reason: VersionReason
    force: boolean
  }): Promise<SaveNoteResult> {
    const row = this.getRow(input.id)
    if (row.deletedAt) throw new NoteError('INVALID', 'Cannot save a deleted note')
    const absolute = this.absolutePath(row)

    if (!input.force && input.baseHash !== null && (await exists(absolute))) {
      const diskContent = await fs.readFile(absolute, 'utf8')
      const diskHash = sha256(diskContent)
      if (diskHash !== input.baseHash && diskHash !== sha256(input.content)) {
        return { status: 'conflict', diskHash, diskContent }
      }
    }

    await this.writeContent(absolute, input.content)
    const hash = sha256(input.content)
    this.notes.update(row.id, { contentHash: hash })
    this.notes.upsertSearchIndex(row.id, row.projectId, row.title, input.content)
    const versionCreated = await this.history.snapshot(row.id, input.content, input.reason)
    const stat = await fs.stat(absolute)
    return { status: 'saved', hash, modifiedAt: Math.round(stat.mtimeMs), versionCreated }
  }

  async restoreVersion(versionId: string): Promise<SaveNoteResult> {
    const version = this.history.getRow(versionId)
    if (!version) throw new NoteError('NOT_FOUND', 'Version not found')
    const current = await this.read(version.noteId)
    // Keep what is on disk now before overwriting it.
    await this.history.snapshot(version.noteId, current.content, 'manual')
    const { content } = await this.history.read(versionId)
    return this.save({
      id: version.noteId,
      content,
      baseHash: null,
      reason: 'restore',
      force: true
    })
  }

  // ---- Trash ----

  async softDelete(id: string): Promise<void> {
    const row = this.getRow(id)
    if (row.deletedAt) return
    const absolute = this.absolutePath(row)
    const trash = this.paths.trashDir('notes')
    await fs.mkdir(trash, { recursive: true })
    if (await exists(absolute)) {
      this.recentWrites.mark(absolute)
      await movePath(absolute, join(trash, `${row.id}${NOTE_FILE_EXTENSION}`))
    }
    this.notes.update(id, { deletedAt: new Date() })
    this.notes.removeSearchIndex(id)
  }

  async restore(id: string): Promise<Note> {
    const row = this.getRow(id)
    if (!row.deletedAt) return toDto(row)
    const trashed = join(this.paths.trashDir('notes'), `${row.id}${NOTE_FILE_EXTENSION}`)
    const allFolders = this.folders.listByProject(row.projectId)
    const folderId =
      row.folderId && allFolders.some((folder) => folder.id === row.folderId) ? row.folderId : null
    const directory = this.paths.folderAbsolutePath(row.projectId, folderId, allFolders)
    await fs.mkdir(directory, { recursive: true })
    const fileName = await uniqueFileName(directory, basename(row.filePath))
    const absolute = join(directory, fileName)
    this.recentWrites.mark(absolute)
    if (await exists(trashed)) await movePath(trashed, absolute)
    else await this.writeContent(absolute, '')
    const filePath = joinPosix(this.paths.folderRelativePath(folderId, allFolders), fileName)
    const updated = this.notes.update(id, { deletedAt: null, folderId, filePath })!
    const content = await fs.readFile(absolute, 'utf8')
    this.notes.upsertSearchIndex(id, row.projectId, row.title, content)
    return toDto(updated)
  }

  async purge(id: string): Promise<void> {
    const row = this.getRow(id)
    if (!row.deletedAt) await this.softDelete(id)
    await fs.rm(join(this.paths.trashDir('notes'), `${row.id}${NOTE_FILE_EXTENSION}`), {
      force: true
    })
    await this.history.removeAll(id)
    this.notes.removeSearchIndex(id)
    this.notes.delete(id)
  }

  // ---- Folders ----

  async deleteFolder(folderId: string): Promise<void> {
    const folder = this.folders.get(folderId)
    if (!folder) throw new NoteError('NOT_FOUND', 'Folder not found')
    const subtree = this.folders.subtree(folderId)
    const inside = this.notes.listByFolder(subtree.map((item) => item.id))
    for (const note of inside) {
      if (!note.deletedAt) await this.softDelete(note.id)
      this.notes.update(note.id, { folderId: null })
    }
    await this.folderService.deleteSubtree(folderId)
  }

  async renameFolder(folderId: string, name: string): Promise<void> {
    const { oldPrefix, newPrefix } = await this.folderService.rename(folderId, name)
    if (oldPrefix === newPrefix) return
    const folder = this.folders.get(folderId)!
    for (const note of this.notes.listByProject(folder.projectId, false)) {
      if (note.filePath === oldPrefix || note.filePath.startsWith(`${oldPrefix}/`)) {
        this.notes.update(note.id, {
          filePath: `${newPrefix}${note.filePath.slice(oldPrefix.length)}`
        })
      }
    }
  }

  /**
   * Moves a folder with its notes and subfolders. Links in the moved notes that point outside the
   * folder (images in `assets/`, other notes) are rewritten for the new depth; links between files
   * that moved together stay as they are.
   */
  async moveFolder(folderId: string, parentId: string | null): Promise<void> {
    const folder = this.folders.get(folderId)
    if (!folder) throw new NoteError('NOT_FOUND', 'Folder not found')
    const { oldPrefix, newPrefix, oldDir, newDir } = await this.folderService.move(
      folderId,
      parentId
    )
    if (oldPrefix === newPrefix) return
    // Links between files that moved together keep their exact text.
    const movedTogether = (absolute: string) => isInsideDirectory(oldDir, absolute)
    for (const note of this.notes.listByProject(folder.projectId, false)) {
      if (!(note.filePath === oldPrefix || note.filePath.startsWith(`${oldPrefix}/`))) continue
      const filePath = `${newPrefix}${note.filePath.slice(oldPrefix.length)}`
      const absolute = this.paths.noteAbsolutePath(note.projectId, filePath)
      const oldNoteDir = join(oldDir, dirname(relative(newDir, absolute)))
      const content = await fs.readFile(absolute, 'utf8').catch(() => null)
      const rewritten =
        content === null
          ? null
          : this.rewriteRelativeLinks(
              content,
              note.projectId,
              oldNoteDir,
              dirname(absolute),
              movedTogether
            )
      if (content !== null && rewritten !== null && rewritten !== content) {
        await this.writeContent(absolute, rewritten)
        this.notes.update(note.id, { filePath, contentHash: sha256(rewritten) })
        this.notes.upsertSearchIndex(note.id, note.projectId, note.title, rewritten)
      } else {
        this.notes.update(note.id, { filePath })
      }
    }
    logger.debug('Folder moved', { id: folderId, from: oldPrefix, to: newPrefix })
  }

  // ---- Helpers ----

  absolutePath(row: Pick<NoteRow, 'projectId' | 'filePath'>): string {
    return this.paths.noteAbsolutePath(row.projectId, row.filePath)
  }

  async writeContent(absolute: string, content: string): Promise<void> {
    this.recentWrites.mark(absolute)
    await writeFileAtomic(absolute, content)
  }

  /** Moves/renames the note file, rewriting relative links so images keep working. */
  private async relocate(row: NoteRow, folderId: string | null, title: string): Promise<NoteRow> {
    const allFolders = this.folders.listByProject(row.projectId)
    if (folderId && !allFolders.some((folder) => folder.id === folderId)) {
      throw new NoteError('NOT_FOUND', 'Folder not found')
    }
    const oldAbsolute = this.absolutePath(row)
    const directory = this.paths.folderAbsolutePath(row.projectId, folderId, allFolders)
    await fs.mkdir(directory, { recursive: true })
    const desired = `${toSafeName(title)}${NOTE_FILE_EXTENSION}`
    const sameDir = dirname(oldAbsolute) === directory
    const fileName = await uniqueFileName(directory, desired, {
      exclude: sameDir ? basename(oldAbsolute) : undefined
    })
    const newAbsolute = join(directory, fileName)
    const filePath = joinPosix(this.paths.folderRelativePath(folderId, allFolders), fileName)

    if (newAbsolute !== oldAbsolute) {
      let content = (await exists(oldAbsolute)) ? await fs.readFile(oldAbsolute, 'utf8') : ''
      if (dirname(oldAbsolute) !== directory) {
        content = this.rewriteRelativeLinks(content, row.projectId, dirname(oldAbsolute), directory)
      }
      this.recentWrites.mark(oldAbsolute)
      await this.writeContent(newAbsolute, content)
      await fs.rm(oldAbsolute, { force: true })
      const updated = this.notes.update(row.id, {
        title,
        folderId,
        filePath,
        contentHash: sha256(content)
      })!
      this.notes.upsertSearchIndex(row.id, row.projectId, title, content)
      logger.debug('Note relocated', { id: row.id, from: row.filePath, to: filePath })
      return updated
    }
    const updated = this.notes.update(row.id, { title, folderId, filePath })!
    const content = await fs.readFile(newAbsolute, 'utf8').catch(() => '')
    this.notes.upsertSearchIndex(row.id, row.projectId, title, content)
    return updated
  }

  private rewriteRelativeLinks(
    content: string,
    projectId: string,
    fromDir: string,
    toDir: string,
    keep: (absolute: string) => boolean = () => false
  ): string {
    const projectDir = this.paths.projectDir(projectId)
    return content.replace(
      MARKDOWN_LINK,
      (match, prefix: string, target: string, suffix: string) => {
        if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#') || target.startsWith('/'))
          return match
        const absolute = resolve(fromDir, ...target.split('/'))
        if (!isInsideDirectory(projectDir, absolute) || keep(absolute)) return match
        const rewritten = toPosix(relative(toDir, absolute))
        return `${prefix}${rewritten}${suffix}`
      }
    )
  }
}

export function toDto(row: NoteRow): Note {
  return {
    id: row.id,
    projectId: row.projectId,
    folderId: row.folderId,
    title: row.title,
    filePath: row.filePath,
    contentHash: row.contentHash,
    isFavorite: row.isFavorite,
    isPinned: row.isPinned,
    sortOrder: row.sortOrder,
    deletedAt: row.deletedAt ? row.deletedAt.getTime() : null,
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime()
  }
}
