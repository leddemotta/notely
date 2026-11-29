import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase, type DatabaseHandle } from '@main/database/client'
import { ProjectRepository } from '@main/repositories/project-repository'
import { FolderRepository } from '@main/repositories/folder-repository'
import { NoteRepository } from '@main/repositories/note-repository'
import { ProjectService } from '@main/services/projects/project-service'
import { FolderService } from '@main/services/notes/folder-service'
import { NoteHistoryService } from '@main/services/notes/note-history-service'
import { NotePaths } from '@main/services/notes/note-paths'
import { NoteService } from '@main/services/notes/note-service'
import { NoteWatcher } from '@main/services/notes/note-watcher'
import { buildDataPaths, ensureDataDirectories } from '@main/services/storage/data-paths'
import { movePath } from '@main/utils/move-path'

/**
 * Regression test: on Windows, renaming a directory that chokidar is watching fails with EPERM,
 * which made deleting a project (move to trash) impossible while the app was running.
 */

let root: string
let db: DatabaseHandle
let paths: NotePaths
let projects: ProjectService
let folders: FolderService
let notes: NoteService
let watcher: NoteWatcher

const exists = (path: string) =>
  fs
    .access(path)
    .then(() => true)
    .catch(() => false)

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'notely-watched-'))
  const dataPaths = buildDataPaths(root)
  await ensureDataDirectories(dataPaths)
  db = openDatabase({ path: ':memory:' })
  paths = new NotePaths(dataPaths)
  const noteRepo = new NoteRepository(db.db)
  const folderRepo = new FolderRepository(db.db)
  const history = new NoteHistoryService(noteRepo, paths)
  folders = new FolderService(folderRepo, paths)
  notes = new NoteService(noteRepo, folderRepo, folders, history, paths)
  projects = new ProjectService(new ProjectRepository(db.db), noteRepo, paths)
  watcher = new NoteWatcher(dataPaths.directories.projects, notes)
  paths.handleReleaser = {
    release: (path) => watcher.release(path),
    restore: (path) => watcher.restore(path)
  }
})

afterEach(async () => {
  await watcher.stop()
  db.close()
  await fs.rm(root, { recursive: true, force: true })
})

const startWatching = async () => {
  watcher.start()
  // Give chokidar time to open its directory handles.
  await new Promise((resolveWait) => setTimeout(resolveWait, 600))
}

describe('deleting watched items', () => {
  it('moves a watched project with folders and notes to the trash', async () => {
    const project = await projects.create({ name: 'Watched project' })
    const folder = await folders.create(project.id, null, 'Docs')
    await notes.create({
      projectId: project.id,
      folderId: folder.id,
      title: 'Inside',
      content: '# a'
    })
    await notes.create({
      projectId: project.id,
      folderId: null,
      title: 'Root note',
      content: '# b'
    })
    await startWatching()

    await projects.delete(project.id)

    expect(await exists(paths.projectDir(project.id))).toBe(false)
    const trashed = await fs.readdir(join(root, 'trash', 'projects'))
    expect(trashed.some((name) => name.startsWith(project.id))).toBe(true)
    expect(projects.get(project.id)).toBeNull()
  })

  it('deletes and renames watched folders', async () => {
    const project = await projects.create({ name: 'Folders' })
    const keep = await folders.create(project.id, null, 'Keep')
    const drop = await folders.create(project.id, null, 'Drop')
    await notes.create({ projectId: project.id, folderId: drop.id, title: 'x', content: 'x' })
    await startWatching()

    await notes.deleteFolder(drop.id)
    await notes.renameFolder(keep.id, 'Kept')

    const notesDir = join(paths.projectDir(project.id), 'notes')
    expect((await fs.readdir(notesDir)).sort()).toEqual(['Kept'])
  })
})

describe('movePath', () => {
  it('restores the watcher and rethrows when the move keeps failing', async () => {
    const calls: string[] = []
    const releaser = {
      release: async (path: string) => {
        calls.push(`release:${path}`)
      },
      restore: (path: string) => {
        calls.push(`restore:${path}`)
      }
    }
    const missing = join(root, 'does-not-exist')
    await expect(movePath(missing, join(root, 'target'), releaser)).rejects.toMatchObject({
      code: 'ENOENT'
    })
    expect(calls).toEqual([`release:${missing}`, `restore:${missing}`])
  })
})
