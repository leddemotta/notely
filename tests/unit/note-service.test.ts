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
import { buildDataPaths, ensureDataDirectories } from '@main/services/storage/data-paths'
import { sha256 } from '@main/utils/hash'

let root: string
let db: DatabaseHandle
let paths: NotePaths
let projects: ProjectService
let folders: FolderService
let notes: NoteService
let history: NoteHistoryService
let projectId: string

const exists = (path: string) =>
  fs
    .access(path)
    .then(() => true)
    .catch(() => false)

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'notely-notes-'))
  const dataPaths = buildDataPaths(root)
  await ensureDataDirectories(dataPaths)
  db = openDatabase({ path: ':memory:' })
  paths = new NotePaths(dataPaths)
  const noteRepo = new NoteRepository(db.db)
  const folderRepo = new FolderRepository(db.db)
  history = new NoteHistoryService(noteRepo, paths)
  folders = new FolderService(folderRepo, paths)
  notes = new NoteService(noteRepo, folderRepo, folders, history, paths)
  projects = new ProjectService(new ProjectRepository(db.db), noteRepo, paths)
  projectId = (await projects.create({ name: 'Test Project' })).id
})

afterEach(async () => {
  db.close()
  await fs.rm(root, { recursive: true, force: true })
})

describe('projects', () => {
  it('creates the project directory structure', async () => {
    for (const sub of ['logo', 'notes', 'assets', 'originals']) {
      expect(await exists(join(root, 'projects', projectId, sub))).toBe(true)
    }
    expect(projects.get(projectId)?.counts).toEqual({ notes: 0, folders: 0 })
  })

  it('moves the project directory to the trash on delete', async () => {
    await notes.create({ projectId, folderId: null, title: 'Keep', content: 'x' })
    await projects.delete(projectId)
    expect(projects.get(projectId)).toBeNull()
    expect(await exists(join(root, 'projects', projectId))).toBe(false)
    const trashed = await fs.readdir(join(root, 'trash', 'projects'))
    expect(trashed.some((entry) => entry.startsWith(projectId))).toBe(true)
  })
})

describe('notes as markdown files', () => {
  it('creates a markdown file named after the title and indexes it for search', async () => {
    const note = await notes.create({
      projectId,
      folderId: null,
      title: 'Meeting: notes',
      content: '# Hello\n\nSearchable body'
    })
    expect(note.filePath).toBe('Meeting notes.md')
    const file = join(root, 'projects', projectId, 'notes', 'Meeting notes.md')
    expect(await fs.readFile(file, 'utf8')).toBe('# Hello\n\nSearchable body')
    expect(notes.search(projectId, 'searchable', 10)).toMatchObject([
      { noteId: note.id, matchedIn: 'content' }
    ])
    expect(notes.search(projectId, 'meeting', 10)).toMatchObject([
      { noteId: note.id, matchedIn: 'title' }
    ])
    expect(projects.get(projectId)?.counts.notes).toBe(1)
  })

  it('resolves duplicate titles with a numeric suffix', async () => {
    const a = await notes.create({ projectId, folderId: null, title: 'Same', content: '' })
    const b = await notes.create({ projectId, folderId: null, title: 'Same', content: '' })
    expect(a.filePath).toBe('Same.md')
    expect(b.filePath).toBe('Same (2).md')
  })

  it('renames the file when the title changes', async () => {
    const note = await notes.create({ projectId, folderId: null, title: 'Old', content: 'body' })
    const renamed = await notes.update(note.id, { title: 'New title' })
    expect(renamed.filePath).toBe('New title.md')
    expect(await exists(join(root, 'projects', projectId, 'notes', 'Old.md'))).toBe(false)
    expect(
      await fs.readFile(join(root, 'projects', projectId, 'notes', 'New title.md'), 'utf8')
    ).toBe('body')
  })

  it('moves notes between folders and rewrites relative asset links', async () => {
    const folder = await folders.create(projectId, null, 'Docs')
    const note = await notes.create({
      projectId,
      folderId: null,
      title: 'Img',
      content: '![pic](../assets/pic.png)'
    })
    const moved = await notes.update(note.id, { folderId: folder.id })
    expect(moved.filePath).toBe('Docs/Img.md')
    const content = await fs.readFile(
      join(root, 'projects', projectId, 'notes', 'Docs', 'Img.md'),
      'utf8'
    )
    expect(content).toBe('![pic](../../assets/pic.png)')
  })

  it('renames folders on disk and updates note paths', async () => {
    const folder = await folders.create(projectId, null, 'Drafts')
    const note = await notes.create({ projectId, folderId: folder.id, title: 'Idea', content: '' })
    await notes.renameFolder(folder.id, 'Ideas')
    expect(notes.get(note.id)?.filePath).toBe('Ideas/Idea.md')
    expect(await exists(join(root, 'projects', projectId, 'notes', 'Ideas', 'Idea.md'))).toBe(true)
    await expect(folders.create(projectId, null, 'ideas')).rejects.toThrow(/already exists/)
  })

  it('moves folders with their notes, keeping links working', async () => {
    const docs = await folders.create(projectId, null, 'Docs')
    const drafts = await folders.create(projectId, null, 'Drafts')
    const deep = await folders.create(projectId, drafts.id, 'Deep')
    const inner = await notes.create({
      projectId,
      folderId: deep.id,
      title: 'Plan',
      content: '![pic](../../../assets/pic.png) [sib](./Other.md) [out](../../Readme.md)'
    })
    await notes.create({ projectId, folderId: deep.id, title: 'Other', content: '' })

    await notes.moveFolder(drafts.id, docs.id)
    const notesDir = join(root, 'projects', projectId, 'notes')
    expect(notes.get(inner.id)?.filePath).toBe('Docs/Drafts/Deep/Plan.md')
    expect(await exists(join(notesDir, 'Drafts'))).toBe(false)
    const moved = await fs.readFile(join(notesDir, 'Docs', 'Drafts', 'Deep', 'Plan.md'), 'utf8')
    // Links out of the folder follow the new depth; links inside it stay as they were.
    expect(moved).toBe(
      '![pic](../../../../assets/pic.png) [sib](./Other.md) [out](../../../Readme.md)'
    )
    expect(folders.list(projectId).find((item) => item.id === deep.id)?.path).toBe(
      'Docs/Drafts/Deep'
    )

    await expect(notes.moveFolder(docs.id, deep.id)).rejects.toThrow(/into itself/)
    await folders.create(projectId, null, 'Drafts')
    await expect(notes.moveFolder(drafts.id, null)).rejects.toThrow(/already exists/)

    const top = await folders.create(projectId, null, 'Top')
    await notes.moveFolder(deep.id, null)
    expect(notes.get(inner.id)?.filePath).toBe('Deep/Plan.md')
    expect(await fs.readFile(join(notesDir, 'Deep', 'Plan.md'), 'utf8')).toBe(
      '![pic](../../assets/pic.png) [sib](./Other.md) [out](../Readme.md)'
    )
    expect(top.parentId).toBeNull()
  })

  it('soft deletes to the trash, restores and purges', async () => {
    const note = await notes.create({
      projectId,
      folderId: null,
      title: 'Temp',
      content: 'keep me'
    })
    await notes.softDelete(note.id)
    expect(notes.tree(projectId).notes).toHaveLength(0)
    expect(notes.listDeleted(projectId)).toHaveLength(1)
    expect(await exists(join(root, 'trash', 'notes', `${note.id}.md`))).toBe(true)
    expect(notes.search(projectId, 'keep', 10)).toHaveLength(0)

    const restored = await notes.restore(note.id)
    expect(restored.deletedAt).toBeNull()
    expect(
      await fs.readFile(join(root, 'projects', projectId, 'notes', restored.filePath), 'utf8')
    ).toBe('keep me')

    await notes.purge(note.id)
    expect(notes.get(note.id)).toBeNull()
  })

  it('deleting a folder trashes its notes and moves the directory', async () => {
    const folder = await folders.create(projectId, null, 'Archive')
    const note = await notes.create({
      projectId,
      folderId: folder.id,
      title: 'Inside',
      content: ''
    })
    await notes.deleteFolder(folder.id)
    expect(notes.get(note.id)?.deletedAt).not.toBeNull()
    expect(folders.list(projectId)).toHaveLength(0)
    expect(await exists(join(root, 'projects', projectId, 'notes', 'Archive'))).toBe(false)
  })
})

describe('saving, conflicts and history', () => {
  it('saves content and reports hashes', async () => {
    const note = await notes.create({ projectId, folderId: null, title: 'Doc', content: 'v1' })
    const first = await notes.read(note.id)
    expect(first.hash).toBe(sha256('v1'))
    const saved = await notes.save({
      id: note.id,
      content: 'v2',
      baseHash: first.hash,
      reason: 'manual',
      force: false
    })
    expect(saved.status).toBe('saved')
    expect((await notes.read(note.id)).content).toBe('v2')
  })

  it('detects external modifications and allows forcing', async () => {
    const note = await notes.create({ projectId, folderId: null, title: 'Doc', content: 'v1' })
    const { hash } = await notes.read(note.id)
    const absolute = join(root, 'projects', projectId, 'notes', 'Doc.md')
    await fs.writeFile(absolute, 'edited outside', 'utf8')
    const conflict = await notes.save({
      id: note.id,
      content: 'mine',
      baseHash: hash,
      reason: 'autosave',
      force: false
    })
    expect(conflict).toMatchObject({ status: 'conflict', diskContent: 'edited outside' })
    const forced = await notes.save({
      id: note.id,
      content: 'mine',
      baseHash: hash,
      reason: 'manual',
      force: true
    })
    expect(forced.status).toBe('saved')
    expect(await fs.readFile(absolute, 'utf8')).toBe('mine')
  })

  it('creates versions on manual saves, coalesces autosaves and restores', async () => {
    const note = await notes.create({
      projectId,
      folderId: null,
      title: 'Doc',
      content: 'v1',
      reason: 'manual'
    })
    await notes.save({ id: note.id, content: 'v2', baseHash: null, reason: 'manual', force: true })
    await notes.save({
      id: note.id,
      content: 'v3',
      baseHash: null,
      reason: 'autosave',
      force: true
    })
    await notes.save({
      id: note.id,
      content: 'v4',
      baseHash: null,
      reason: 'autosave',
      force: true
    })
    const versions = history.list(note.id)
    expect(versions.map((version) => version.reason)).toEqual(['manual', 'manual'])
    const oldest = versions[versions.length - 1]
    expect((await history.read(oldest.id)).content).toBe('v1')

    const restored = await notes.restoreVersion(oldest.id)
    expect(restored.status).toBe('saved')
    expect((await notes.read(note.id)).content).toBe('v1')
    // The pre-restore content was snapshotted first.
    expect(history.list(note.id).map((version) => version.reason)).toContain('restore')
  })

  it('adopts the disk version when reading a file changed outside', async () => {
    const note = await notes.create({ projectId, folderId: null, title: 'Doc', content: 'v1' })
    await fs.writeFile(join(root, 'projects', projectId, 'notes', 'Doc.md'), 'external', 'utf8')
    const read = await notes.read(note.id)
    expect(read.content).toBe('external')
    expect(notes.get(note.id)?.contentHash).toBe(sha256('external'))
  })
})
