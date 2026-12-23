import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { openDatabase, type DatabaseHandle } from '@main/database/client'
import { FolderRepository } from '@main/repositories/folder-repository'
import { MediaRepository } from '@main/repositories/media-repository'
import { NoteRepository } from '@main/repositories/note-repository'
import { ProjectRepository } from '@main/repositories/project-repository'
import { AssetService } from '@main/services/assets/asset-service'
import { MediaService } from '@main/services/media/media-service'
import { FolderService } from '@main/services/notes/folder-service'
import { NoteHistoryService } from '@main/services/notes/note-history-service'
import { NotePaths } from '@main/services/notes/note-paths'
import { NoteService } from '@main/services/notes/note-service'
import { ProjectService } from '@main/services/projects/project-service'
import { buildDataPaths, ensureDataDirectories } from '@main/services/storage/data-paths'

describe('videos in notes (assets)', () => {
  let root: string
  let outside: string
  let db: DatabaseHandle
  let assets: AssetService
  let media: MediaService
  let projectId: string
  let noteId: string

  beforeEach(async () => {
    root = await fs.mkdtemp(join(tmpdir(), 'notely-video-'))
    outside = await fs.mkdtemp(join(tmpdir(), 'notely-video-src-'))
    const paths = buildDataPaths(root)
    await ensureDataDirectories(paths)
    db = openDatabase({ path: ':memory:' })
    const notePaths = new NotePaths(paths)
    const projectRepo = new ProjectRepository(db.db)
    const folderRepo = new FolderRepository(db.db)
    const noteRepo = new NoteRepository(db.db)
    const folders = new FolderService(folderRepo, notePaths)
    const notes = new NoteService(
      noteRepo,
      folderRepo,
      folders,
      new NoteHistoryService(noteRepo, notePaths),
      notePaths
    )
    const projects = new ProjectService(projectRepo, noteRepo, notePaths)
    media = new MediaService(new MediaRepository(db.db), projectRepo)
    assets = new AssetService(notePaths, notes, media)
    projectId = (await projects.create({ name: 'Clips' })).id
    noteId = (await notes.create({ projectId, folderId: null, title: 'Watch', content: '' })).id
  })

  afterEach(async () => {
    db.close()
    await fs.rm(root, { recursive: true, force: true })
    await fs.rm(outside, { recursive: true, force: true })
  })

  it('copies a video into the project assets and resolves its relative path', async () => {
    const source = join(outside, 'My clip.mp4')
    await fs.writeFile(source, 'fake-video-bytes')
    const video = await assets.importVideo({ projectId, noteId, sourcePath: source })
    expect(video).toMatchObject({
      markdownPath: '../assets/My-clip.mp4',
      title: 'My clip',
      linked: false
    })
    expect(video.displayUrl).toBe(`notely-asset://${projectId}/assets/My-clip.mp4`)
    const copied = join(root, 'projects', projectId, 'assets', 'My-clip.mp4')
    expect(await fs.readFile(copied, 'utf8')).toBe('fake-video-bytes')
    expect(assets.resolve(projectId, noteId, video.markdownPath)).toBe(video.displayUrl)
  })

  it('links a video inside a linked media folder instead of copying it', async () => {
    await fs.mkdir(join(outside, 'trips'))
    const source = join(outside, 'trips', 'Beach day.webm')
    await fs.writeFile(source, 'webm')
    const [folder] = await media.addSources(projectId, 'folder', [outside])
    const video = await assets.importVideo({ projectId, noteId, sourcePath: source })
    expect(video).toMatchObject({ linked: true, title: 'Beach day' })
    expect(video.markdownPath).toBe(pathToFileURL(source).href)
    expect(video.displayUrl).toBe(`notely-asset://media/${folder.id}/trips/Beach%20day.webm`)
    const copies = await fs.readdir(join(root, 'projects', projectId, 'assets')).catch(() => [])
    expect(copies).toEqual([])
    // The file: URL in the Markdown maps back to the linked file.
    expect(assets.resolve(projectId, noteId, video.markdownPath)).toBe(video.displayUrl)
  })

  it('never resolves file: URLs outside the linked folders, nor non-video files', async () => {
    const secret = join(outside, 'secret.mp4')
    await fs.writeFile(secret, 'x')
    expect(assets.resolve(projectId, noteId, pathToFileURL(secret).href)).toBe('')
    await expect(
      assets.importVideo({ projectId, noteId, sourcePath: join(outside, 'notes.txt') })
    ).rejects.toThrow(/Unsupported video type/)
    await expect(
      assets.importVideo({ projectId, noteId, sourcePath: join(outside, 'missing.mp4') })
    ).rejects.toThrow(/not found/)
    await expect(
      assets.importVideo({ projectId, noteId, sourcePath: 'relative/clip.mp4' })
    ).rejects.toThrow(/Unsupported video type/)
  })
})
