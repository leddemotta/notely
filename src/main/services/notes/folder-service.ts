import { promises as fs } from 'node:fs'
import { dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { Folder } from '@shared/schemas/notes'
import type { Folder as FolderRow } from '@main/database/schemas'
import { FolderRepository } from '@main/repositories/folder-repository'
import { NotePaths } from '@main/services/notes/note-paths'
import { exists, timestampSlug, toSafeName } from '@main/utils/fs-names'
import { movePath } from '@main/utils/move-path'

export class FolderError extends Error {
  constructor(
    readonly code: 'NOT_FOUND' | 'DUPLICATE' | 'INVALID',
    message: string
  ) {
    super(message)
    this.name = 'FolderError'
  }
}

/**
 * Folders are real directories under `projects/{id}/notes/`.
 * Names must be unique among siblings (case-insensitive) because they become directory names.
 */
export class FolderService {
  constructor(
    private readonly folders: FolderRepository,
    private readonly paths: NotePaths
  ) {}

  list(projectId: string): Folder[] {
    const rows = this.folders.listByProject(projectId)
    return rows.map((row) => this.toDto(row, rows))
  }

  getRow(id: string): FolderRow | null {
    return this.folders.get(id)
  }

  getDto(id: string): Folder | null {
    const row = this.folders.get(id)
    return row ? this.toDto(row, this.folders.listByProject(row.projectId)) : null
  }

  async create(projectId: string, parentId: string | null, name: string): Promise<Folder> {
    if (parentId) {
      const parent = this.folders.get(parentId)
      if (!parent || parent.projectId !== projectId)
        throw new FolderError('NOT_FOUND', 'Parent folder not found')
    }
    this.assertUniqueName(projectId, parentId, name, null)
    const all = this.folders.listByProject(projectId)
    const parentDir = this.paths.folderAbsolutePath(projectId, parentId, all)
    const dirName = toSafeName(name, 'folder')
    await fs.mkdir(join(parentDir, dirName), { recursive: true })
    const row = this.folders.insert({
      id: randomUUID(),
      projectId,
      parentId,
      name,
      sortOrder: this.folders.siblings(projectId, parentId).length
    })
    return this.toDto(row, this.folders.listByProject(projectId))
  }

  /** Renames the folder and its directory. Returns the folder plus a path rewrite the caller must apply to notes. */
  async rename(
    id: string,
    name: string
  ): Promise<{ folder: Folder; oldPrefix: string; newPrefix: string }> {
    const row = this.folders.get(id)
    if (!row) throw new FolderError('NOT_FOUND', 'Folder not found')
    this.assertUniqueName(row.projectId, row.parentId, name, id)
    const before = this.folders.listByProject(row.projectId)
    const oldPrefix = this.paths.folderRelativePath(id, before)
    const oldDir = this.paths.folderAbsolutePath(row.projectId, id, before)
    const updated = this.folders.rename(id, name)!
    const after = this.folders.listByProject(row.projectId)
    const newPrefix = this.paths.folderRelativePath(id, after)
    const newDir = this.paths.folderAbsolutePath(row.projectId, id, after)
    if (oldDir !== newDir) {
      if (await exists(newDir)) {
        // Roll back the rename; the directory name is taken by something outside Notely.
        this.folders.rename(id, row.name)
        throw new FolderError('DUPLICATE', 'A directory with that name already exists')
      }
      await movePath(oldDir, newDir, this.paths.handleReleaser)
      this.paths.handleReleaser.restore(newDir)
    }
    return { folder: this.toDto(updated, after), oldPrefix, newPrefix }
  }

  /**
   * Moves the folder (with everything inside) under another folder, or to the top level with
   * `parentId` null. Returns the path rewrite the caller must apply to the notes inside, and the
   * old and new directories (for links that point out of the folder).
   */
  async move(
    id: string,
    parentId: string | null
  ): Promise<{
    folder: Folder
    oldPrefix: string
    newPrefix: string
    oldDir: string
    newDir: string
  }> {
    const row = this.folders.get(id)
    if (!row) throw new FolderError('NOT_FOUND', 'Folder not found')
    const before = this.folders.listByProject(row.projectId)
    const oldPrefix = this.paths.folderRelativePath(id, before)
    const oldDir = this.paths.folderAbsolutePath(row.projectId, id, before)
    if (parentId === row.parentId) {
      return {
        folder: this.toDto(row, before),
        oldPrefix,
        newPrefix: oldPrefix,
        oldDir,
        newDir: oldDir
      }
    }
    if (parentId !== null) {
      const parent = this.folders.get(parentId)
      if (!parent || parent.projectId !== row.projectId)
        throw new FolderError('NOT_FOUND', 'Folder not found')
      if (this.folders.subtree(id).some((folder) => folder.id === parentId))
        throw new FolderError('INVALID', 'A folder cannot be moved into itself')
    }
    this.assertUniqueName(row.projectId, parentId, row.name, id)
    const sortOrder = this.folders.siblings(row.projectId, parentId).length
    const updated = this.folders.setParent(id, parentId, sortOrder)!
    const after = this.folders.listByProject(row.projectId)
    const newPrefix = this.paths.folderRelativePath(id, after)
    const newDir = this.paths.folderAbsolutePath(row.projectId, id, after)
    if (await exists(newDir)) {
      // The directory name is taken by something outside Notely: undo.
      this.folders.setParent(id, row.parentId, row.sortOrder)
      throw new FolderError('DUPLICATE', 'A directory with that name already exists')
    }
    await fs.mkdir(dirname(newDir), { recursive: true })
    if (await exists(oldDir)) {
      await movePath(oldDir, newDir, this.paths.handleReleaser)
      this.paths.handleReleaser.restore(newDir)
    } else {
      await fs.mkdir(newDir, { recursive: true })
    }
    return { folder: this.toDto(updated, after), oldPrefix, newPrefix, oldDir, newDir }
  }

  /**
   * Removes the folder subtree from the database and moves its directory to the trash.
   * Note rows inside must be handled by the note service before calling this.
   */
  async deleteSubtree(id: string): Promise<FolderRow[]> {
    const row = this.folders.get(id)
    if (!row) throw new FolderError('NOT_FOUND', 'Folder not found')
    const all = this.folders.listByProject(row.projectId)
    const subtree = this.folders.subtree(id)
    const dir = this.paths.folderAbsolutePath(row.projectId, id, all)
    const trash = this.paths.trashDir('folders')
    await fs.mkdir(trash, { recursive: true })
    if (await exists(dir)) {
      await movePath(dir, join(trash, `${id}-${timestampSlug()}`), this.paths.handleReleaser)
    }
    this.folders.delete(id)
    return subtree
  }

  private assertUniqueName(
    projectId: string,
    parentId: string | null,
    name: string,
    exceptId: string | null
  ): void {
    const safe = toSafeName(name, 'folder').toLowerCase()
    const clash = this.folders
      .siblings(projectId, parentId)
      .some(
        (sibling) =>
          sibling.id !== exceptId && toSafeName(sibling.name, 'folder').toLowerCase() === safe
      )
    if (clash) throw new FolderError('DUPLICATE', 'A folder with that name already exists here')
  }

  toDto(row: FolderRow, all: FolderRow[]): Folder {
    return {
      id: row.id,
      projectId: row.projectId,
      parentId: row.parentId,
      name: row.name,
      path: this.paths.folderRelativePath(row.id, all),
      sortOrder: row.sortOrder,
      createdAt: row.createdAt.getTime(),
      updatedAt: row.updatedAt.getTime()
    }
  }
}
