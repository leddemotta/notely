import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase, type DatabaseHandle } from '@main/database/client'
import { ProjectRepository } from '@main/repositories/project-repository'
import { FolderRepository } from '@main/repositories/folder-repository'
import { NoteRepository } from '@main/repositories/note-repository'
import { TaskRepository } from '@main/repositories/task-repository'
import { BookmarkRepository } from '@main/repositories/bookmark-repository'
import { ProjectService } from '@main/services/projects/project-service'
import { FolderService } from '@main/services/notes/folder-service'
import { NoteHistoryService } from '@main/services/notes/note-history-service'
import { NotePaths } from '@main/services/notes/note-paths'
import { NoteService } from '@main/services/notes/note-service'
import { TaskService } from '@main/services/tasks/task-service'
import { BookmarkService } from '@main/services/bookmarks/bookmark-service'
import { SearchService, toFtsQuery, toLikePattern } from '@main/services/search/search-service'
import { buildDataPaths, ensureDataDirectories } from '@main/services/storage/data-paths'

let root: string
let db: DatabaseHandle
let search: SearchService

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'notely-search-'))
  const dataPaths = buildDataPaths(root)
  await ensureDataDirectories(dataPaths)
  db = openDatabase({ path: ':memory:' })
  const paths = new NotePaths(dataPaths)
  const noteRepo = new NoteRepository(db.db)
  const folderRepo = new FolderRepository(db.db)
  const projectRepo = new ProjectRepository(db.db)
  const history = new NoteHistoryService(noteRepo, paths)
  const folders = new FolderService(folderRepo, paths)
  const notes = new NoteService(noteRepo, folderRepo, folders, history, paths)
  const projects = new ProjectService(projectRepo, noteRepo, paths)
  const tasks = new TaskService(new TaskRepository(db.db), projectRepo, noteRepo)
  const bookmarks = new BookmarkService(new BookmarkRepository(db.db), projectRepo, dataPaths)
  search = new SearchService(db.db)

  const project = await projects.create({ name: 'Aurora Website', description: 'Marketing site' })
  await projects.create({ name: 'Internal tools' })
  const note = await notes.create({
    projectId: project.id,
    folderId: null,
    title: 'Deployment checklist',
    content: '# Deploy\n\nRun the aurora migration before the release.'
  })
  const removed = await notes.create({
    projectId: project.id,
    folderId: null,
    title: 'Old aurora draft',
    content: 'aurora'
  })
  await notes.softDelete(removed.id)
  expect(note.id).toBeTruthy()
  tasks.create({ title: 'Review aurora copy', scheduledDate: '2026-11-29', projectId: project.id })
  tasks.create({ title: 'Pay invoices', scheduledDate: '2026-11-29' })
  await bookmarks.create({
    url: 'https://aurora.example.com/docs',
    title: 'Aurora docs',
    fetchMetadata: false
  })
})

afterEach(async () => {
  db.close()
  await fs.rm(root, { recursive: true, force: true })
})

describe('global search', () => {
  it('finds notes (full text), projects, tasks and bookmarks', () => {
    const result = search.search({ query: 'aurora' })
    expect(result.projects.map((item) => item.name)).toEqual(['Aurora Website'])
    expect(result.tasks.map((item) => item.title)).toEqual(['Review aurora copy'])
    expect(result.bookmarks.map((item) => item.title)).toEqual(['Aurora docs'])
    expect(result.notes.map((item) => item.title)).toEqual(['Deployment checklist'])
    expect(result.notes[0].projectName).toBe('Aurora Website')
    expect(result.notes[0].snippet).toContain('[[aurora]]')
  })

  it('matches prefixes in notes and ignores deleted notes', () => {
    expect(search.search({ query: 'migra' }).notes).toHaveLength(1)
    expect(search.search({ query: 'draft' }).notes).toHaveLength(0)
  })

  it('treats LIKE wildcards and FTS syntax as plain text', () => {
    expect(search.search({ query: '%' }).projects).toHaveLength(0)
    expect(search.search({ query: '"unbalanced' }).notes).toHaveLength(0)
    expect(toLikePattern('50%_off')).toBe('%50\\%\\_off%')
    expect(toFtsQuery('a "b"')).toBe('"a"* """b"""*')
  })

  it('respects the per-section limit', () => {
    expect(search.search({ query: 'a', limit: 1 }).projects).toHaveLength(1)
  })
})
