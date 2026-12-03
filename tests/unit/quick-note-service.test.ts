import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase, type DatabaseHandle } from '@main/database/client'
import { FolderRepository } from '@main/repositories/folder-repository'
import { NoteRepository } from '@main/repositories/note-repository'
import { ProjectRepository } from '@main/repositories/project-repository'
import { QuickNoteRepository } from '@main/repositories/quick-note-repository'
import { FolderService } from '@main/services/notes/folder-service'
import { NoteHistoryService } from '@main/services/notes/note-history-service'
import { NotePaths } from '@main/services/notes/note-paths'
import { NoteService } from '@main/services/notes/note-service'
import { ProjectService } from '@main/services/projects/project-service'
import { QuickNoteService } from '@main/services/quick-notes/quick-note-service'
import { buildDataPaths, ensureDataDirectories } from '@main/services/storage/data-paths'

describe('quick note service', () => {
  let root: string
  let db: DatabaseHandle
  let projects: ProjectService
  let notes: NoteService
  let service: QuickNoteService

  beforeEach(async () => {
    root = await fs.mkdtemp(join(tmpdir(), 'notely-qn-'))
    const paths = buildDataPaths(root)
    await ensureDataDirectories(paths)
    db = openDatabase({ path: ':memory:' })
    const notePaths = new NotePaths(paths)
    const projectRepo = new ProjectRepository(db.db)
    const folderRepo = new FolderRepository(db.db)
    const noteRepo = new NoteRepository(db.db)
    const history = new NoteHistoryService(noteRepo, notePaths)
    const folders = new FolderService(folderRepo, notePaths)
    notes = new NoteService(noteRepo, folderRepo, folders, history, notePaths)
    projects = new ProjectService(projectRepo, noteRepo, notePaths)
    service = new QuickNoteService(new QuickNoteRepository(db.db), projectRepo, notes)
  })

  afterEach(async () => {
    db.close()
    await fs.rm(root, { recursive: true, force: true })
  })

  it('creates, lists newest first, updates and deletes quick notes', async () => {
    const project = await projects.create({ name: 'Alpha' })
    const first = service.create({ content: 'First thought', projectId: null })
    const second = service.create({ content: 'Second thought', projectId: project.id })

    expect(service.list().map((item) => item.id)).toEqual([second.id, first.id])

    const updated = service.update({
      id: first.id,
      patch: { content: 'Updated thought', projectId: project.id }
    })
    expect(updated.content).toBe('Updated thought')
    expect(updated.projectId).toBe(project.id)

    service.delete(first.id)
    expect(service.list().map((item) => item.id)).toEqual([second.id])
  })

  it('appends a quick note to an existing project note and removes it by default', async () => {
    const project = await projects.create({ name: 'Beta' })
    const target = await notes.create({
      projectId: project.id,
      folderId: null,
      title: 'Meeting notes',
      content: '# Meeting\n\nExisting line'
    })
    const qn = service.create({ content: 'Follow up with design team', projectId: project.id })

    const result = await service.transferToNote({
      id: qn.id,
      projectId: project.id,
      noteId: target.id,
      removeAfterTransfer: true
    })

    expect(result.removed).toBe(true)
    expect(result.note.id).toBe(target.id)
    expect(service.list()).toHaveLength(0)

    const disk = await notes.read(target.id)
    expect(disk.content).toBe('# Meeting\n\nExisting line\n\nFollow up with design team\n')
  })

  it('creates a new project note and keeps the quick note when removeAfterTransfer is false', async () => {
    const project = await projects.create({ name: 'Gamma' })
    const qn = service.create({ content: 'New idea\nWith extra details', projectId: null })

    const result = await service.transferToNote({
      id: qn.id,
      projectId: project.id,
      noteId: null,
      newNoteTitle: 'Inbox Idea',
      removeAfterTransfer: false
    })

    expect(result.removed).toBe(false)
    expect(result.note.title).toBe('Inbox Idea')
    expect(service.list().map((item) => item.id)).toEqual([qn.id])

    const disk = await notes.read(result.note.id)
    expect(disk.content).toBe('New idea\nWith extra details\n')
  })

  it('rejects transferring an empty quick note', async () => {
    const project = await projects.create({ name: 'Delta' })
    const qn = service.create({ content: '   \n  ', projectId: null })
    await expect(
      service.transferToNote({
        id: qn.id,
        projectId: project.id,
        noteId: null,
        removeAfterTransfer: true
      })
    ).rejects.toMatchObject({ code: 'INVALID' })
  })
})
