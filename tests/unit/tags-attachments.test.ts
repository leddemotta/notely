import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase, type DatabaseHandle } from '@main/database/client'
import { ProjectRepository } from '@main/repositories/project-repository'
import { NoteRepository } from '@main/repositories/note-repository'
import { TaskRepository } from '@main/repositories/task-repository'
import { TagRepository } from '@main/repositories/tag-repository'
import { BookmarkRepository } from '@main/repositories/bookmark-repository'
import { ProjectService } from '@main/services/projects/project-service'
import { BookmarkService } from '@main/services/bookmarks/bookmark-service'
import { NotePaths } from '@main/services/notes/note-paths'
import { TaskService } from '@main/services/tasks/task-service'
import { TagError, TagService } from '@main/services/tags/tag-service'
import {
  TaskAttachmentError,
  TaskAttachmentService
} from '@main/services/tasks/task-attachment-service'
import { buildDataPaths, ensureDataDirectories } from '@main/services/storage/data-paths'

const TODAY = '2026-12-15'
/** Smallest valid PNG (1×1). */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
)

let root: string
let db: DatabaseHandle
let tags: TagService
let attachments: TaskAttachmentService
let tasks: TaskService
let projects: ProjectService
let bookmarks: BookmarkService

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'notely-tags-'))
  const dataPaths = buildDataPaths(root)
  await ensureDataDirectories(dataPaths)
  db = openDatabase({ path: ':memory:' })
  const projectRepo = new ProjectRepository(db.db)
  const noteRepo = new NoteRepository(db.db)
  tags = new TagService(new TagRepository(db.db))
  attachments = new TaskAttachmentService(db.db, dataPaths.directories.attachments)
  projects = new ProjectService(projectRepo, noteRepo, new NotePaths(dataPaths), (ids) =>
    tags.tagIdsFor('project', ids)
  )
  bookmarks = new BookmarkService(
    new BookmarkRepository(db.db),
    projectRepo,
    dataPaths,
    (ids) => tags.tagIdsFor('bookmark', ids),
    (id) => tags.removeEntities('bookmark', [id])
  )
  tasks = new TaskService(new TaskRepository(db.db), projectRepo, noteRepo, {
    attachmentCounts: (ids) => attachments.counts(ids),
    coverUrls: (ids) => attachments.coverUrls(ids),
    tagIds: (ids) => tags.tagIdsFor('task', ids),
    onDeleted: (ids) => tags.removeEntities('task', ids),
    onDuplicated: (sourceId, copyId) =>
      tags.setTags('task', copyId, tags.tagIdsOf('task', sourceId))
  })
})

afterEach(async () => {
  db.close()
  await fs.rm(root, { recursive: true, force: true })
})

describe('tags', () => {
  it('creates, reuses names case-insensitively, renames and counts usage', () => {
    const urgent = tags.create({ name: 'Urgent', color: 'red' })
    expect(tags.create({ name: 'urgent' }).id).toBe(urgent.id)
    const client = tags.create({ name: 'Client A' })
    expect(() => tags.update({ id: client.id, name: 'URGENT' })).toThrow(TagError)
    expect(tags.update({ id: client.id, name: 'Client B', color: 'blue' })).toMatchObject({
      name: 'Client B',
      color: 'blue'
    })

    const task = tasks.create({ title: 'Call', scheduledDate: TODAY })
    expect(tags.setTags('task', task.id, [urgent.id, client.id, urgent.id])).toEqual([
      client.id,
      urgent.id
    ])
    expect(tasks.get(task.id).tagIds).toEqual([client.id, urgent.id])
    expect(tags.list().find((tag) => tag.id === urgent.id)?.usage).toBe(1)
    expect(() => tags.setTags('task', task.id, ['00000000-0000-4000-8000-000000000000'])).toThrow(
      TagError
    )
  })

  it('puts tags on projects and bookmarks and cleans up after deletes', async () => {
    const tag = tags.create({ name: 'Work' })
    const project = await projects.create({ name: 'P' })
    tags.setTags('project', project.id, [tag.id])
    expect(projects.get(project.id)?.tagIds).toEqual([tag.id])

    const { bookmark } = await bookmarks.create({
      url: 'https://example.com',
      title: 'Example',
      fetchMetadata: false
    })
    tags.setTags('bookmark', bookmark.id, [tag.id])
    expect(bookmarks.get(bookmark.id).tagIds).toEqual([tag.id])
    await bookmarks.delete(bookmark.id)

    const task = tasks.create({ title: 'A', scheduledDate: TODAY })
    tags.setTags('task', task.id, [tag.id])
    const copy = tasks.duplicate(task.id)
    expect(copy.tagIds).toEqual([tag.id])
    tasks.delete(task.id)
    expect(tags.list()[0].usage).toBe(2) // project + the copy

    // Deleting the tag removes it everywhere.
    tags.delete(tag.id)
    expect(tasks.get(copy.id).tagIds).toEqual([])
    expect(projects.get(project.id)?.tagIds).toEqual([])
    expect(tags.sweepOrphans()).toBe(0)
  })

  it('keeps known ids only for vault records', () => {
    const a = tags.create({ name: 'A' })
    expect(tags.knownIds([a.id, '00000000-0000-4000-8000-000000000000', a.id])).toEqual([a.id])
  })
})

describe('task attachments', () => {
  it('stores, lists, counts, copies and removes images', async () => {
    const task = tasks.create({ title: 'With image', scheduledDate: TODAY })
    const added = await attachments.add({
      taskId: task.id,
      name: 'screenshot.png',
      mimeType: 'image/png',
      dataBase64: PNG.toString('base64')
    })
    expect(added).toMatchObject({ taskId: task.id, name: 'screenshot.png', mimeType: 'image/png' })
    expect(added.url).toMatch(/^notely-asset:\/\/attachments\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.png$/)
    expect(tasks.get(task.id).attachmentCount).toBe(1)
    expect(tasks.get(task.id).coverUrl).toBe(added.url)
    expect(tasks.create({ title: 'No image', scheduledDate: TODAY }).coverUrl).toBeNull()

    const fileName = added.url.split('/').pop()!
    const stored = attachments.resolveAssetPath(task.id, fileName)
    expect(stored).not.toBeNull()
    expect(await fs.readFile(stored!)).toEqual(PNG)
    expect(attachments.resolveAssetPath(task.id, '../x.png')).toBeNull()

    // A picked file that is not really an image is skipped.
    const fake = join(root, 'fake.png')
    await fs.writeFile(fake, 'not an image')
    const real = join(root, 'real.png')
    await fs.writeFile(real, PNG)
    expect(await attachments.addFiles(task.id, [fake, real])).toHaveLength(1)

    const copy = tasks.duplicate(task.id)
    await attachments.copy(task.id, copy.id)
    expect(attachments.list(copy.id)).toHaveLength(2)

    await attachments.remove(added.id)
    expect(attachments.list(task.id)).toHaveLength(1)
    await expect(fs.stat(stored!)).rejects.toThrow()
  })

  it('rejects bad data and sweeps folders of deleted tasks', async () => {
    const task = tasks.create({ title: 'T', scheduledDate: TODAY })
    await expect(
      attachments.add({
        taskId: task.id,
        name: 'x.png',
        mimeType: 'image/png',
        dataBase64: Buffer.from('<svg/>').toString('base64')
      })
    ).rejects.toBeInstanceOf(TaskAttachmentError)
    await attachments.add({
      taskId: task.id,
      name: 'x.png',
      mimeType: 'image/png',
      dataBase64: PNG.toString('base64')
    })
    const folder = join(root, 'attachments', 'tasks', task.id)
    await fs.writeFile(join(folder, 'stray.png'), PNG)
    tasks.delete(task.id)
    expect(attachments.counts([task.id]).get(task.id)).toBeUndefined()
    expect(await attachments.sweep()).toBe(1)
    await expect(fs.stat(folder)).rejects.toThrow()
  })
})
