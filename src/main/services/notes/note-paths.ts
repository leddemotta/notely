import { dirname, join, posix, relative, resolve } from 'node:path'
import { ASSET_PROTOCOL, PROJECT_SUBDIRECTORIES } from '@shared/constants/storage'
import type { Folder as FolderRow } from '@main/database/schemas'
import { isInsideDirectory, type DataPaths } from '@main/services/storage/data-paths'
import { joinPosix, toPosix, toSafeName } from '@main/utils/fs-names'
import { noopReleaser, type HandleReleaser } from '@main/utils/move-path'

/**
 * Resolves filesystem locations for projects, folders and notes.
 * Everything is derived from stable ids; user-facing names only influence file names.
 */
export class NotePaths {
  /**
   * Set by the main process once the file watcher runs, so services can release its handles on a
   * directory before moving it (Windows refuses to rename watched directories).
   */
  handleReleaser: HandleReleaser = noopReleaser

  constructor(private readonly paths: DataPaths) {}

  projectDir(projectId: string): string {
    return join(this.paths.directories.projects, projectId)
  }

  projectSubdir(projectId: string, sub: (typeof PROJECT_SUBDIRECTORIES)[number]): string {
    return join(this.projectDir(projectId), sub)
  }

  notesDir(projectId: string): string {
    return this.projectSubdir(projectId, 'notes')
  }

  /** Posix path of a folder relative to the notes directory, built from the folder chain. */
  folderRelativePath(folderId: string | null, folders: FolderRow[]): string {
    const segments: string[] = []
    let current = folderId ? folders.find((folder) => folder.id === folderId) : undefined
    let guard = 0
    while (current && guard < 64) {
      segments.unshift(toSafeName(current.name, 'folder'))
      current = current.parentId
        ? folders.find((folder) => folder.id === current!.parentId)
        : undefined
      guard += 1
    }
    return segments.join('/')
  }

  folderAbsolutePath(projectId: string, folderId: string | null, folders: FolderRow[]): string {
    return this.ensureInsideProject(
      projectId,
      join(
        this.notesDir(projectId),
        ...this.folderRelativePath(folderId, folders).split('/').filter(Boolean)
      )
    )
  }

  noteAbsolutePath(projectId: string, filePath: string): string {
    return this.ensureInsideProject(
      projectId,
      join(this.notesDir(projectId), ...filePath.split('/'))
    )
  }

  /** Relative posix path from the directory of a note to a file inside the project. */
  relativeFromNote(projectId: string, noteFilePath: string, absoluteTarget: string): string {
    const noteDir = dirname(this.noteAbsolutePath(projectId, noteFilePath))
    return toPosix(relative(noteDir, absoluteTarget))
  }

  /** Resolves a relative link written inside a note to an absolute path, or null when it escapes the project. */
  resolveFromNote(projectId: string, noteFilePath: string, relativeTarget: string): string | null {
    const noteDir = dirname(this.noteAbsolutePath(projectId, noteFilePath))
    const absolute = resolve(noteDir, ...relativeTarget.split('/'))
    return isInsideDirectory(this.projectDir(projectId), absolute) ? absolute : null
  }

  /** Builds an asset-protocol URL for a file inside the project directory. */
  assetUrl(projectId: string, absolutePath: string, cacheKey?: string | number): string {
    const rel = toPosix(relative(this.projectDir(projectId), absolutePath))
    const encoded = rel.split('/').map(encodeURIComponent).join('/')
    const suffix = cacheKey !== undefined ? `?v=${encodeURIComponent(String(cacheKey))}` : ''
    return `${ASSET_PROTOCOL}://${projectId}/${encoded}${suffix}`
  }

  historyDir(noteId: string): string {
    return join(this.paths.directories.history, noteId)
  }

  trashDir(kind: 'projects' | 'folders' | 'notes'): string {
    return join(this.paths.directories.trash, kind)
  }

  ensureInsideProject(projectId: string, candidate: string): string {
    if (!isInsideDirectory(this.projectDir(projectId), candidate)) {
      throw new Error('Path escapes the project directory')
    }
    return candidate
  }

  static posixJoin = joinPosix
  static posix = posix
}
