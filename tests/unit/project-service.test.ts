import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { GENERAL_PROJECT_ID } from '@shared/constants/projects'
import { openDatabase, type DatabaseHandle } from '@main/database/client'
import { ProjectRepository } from '@main/repositories/project-repository'
import { NoteRepository } from '@main/repositories/note-repository'
import { NotePaths } from '@main/services/notes/note-paths'
import { ProjectService, ProtectedProjectError } from '@main/services/projects/project-service'
import { buildDataPaths, ensureDataDirectories } from '@main/services/storage/data-paths'

let root: string
let db: DatabaseHandle
let projects: ProjectService

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'notely-projects-'))
  const dataPaths = buildDataPaths(root)
  await ensureDataDirectories(dataPaths)
  db = openDatabase({ path: ':memory:' })
  projects = new ProjectService(
    new ProjectRepository(db.db),
    new NoteRepository(db.db),
    new NotePaths(dataPaths)
  )
})

afterEach(async () => {
  db.close()
  await fs.rm(root, { recursive: true, force: true })
})

describe('General project', () => {
  it('is created once with the given name, its directories and listed first', async () => {
    const created = await projects.ensureGeneral('General')
    expect(created.id).toBe(GENERAL_PROJECT_ID)
    expect(created.isSystem).toBe(true)
    expect(created.name).toBe('General')
    for (const sub of ['notes', 'assets', 'logo', 'originals']) {
      await expect(fs.stat(join(root, 'projects', GENERAL_PROJECT_ID, sub))).resolves.toBeTruthy()
    }

    // A second start keeps the existing row (the name is not reset).
    projects.update({ id: GENERAL_PROJECT_ID, patch: { description: 'Loose notes' } })
    const again = await projects.ensureGeneral('Geral')
    expect(again.name).toBe('General')
    expect(again.description).toBe('Loose notes')
    expect(projects.list()).toHaveLength(1)

    const other = await projects.create({ name: 'Alpha' })
    expect(other.isSystem).toBe(false)
    expect(projects.list().map((project) => project.id)).toEqual([GENERAL_PROJECT_ID, other.id])
  })

  it('cannot be deleted, renamed or archived, but can be edited otherwise', async () => {
    await projects.ensureGeneral('General')
    await expect(projects.delete(GENERAL_PROJECT_ID)).rejects.toBeInstanceOf(ProtectedProjectError)
    expect(() => projects.update({ id: GENERAL_PROJECT_ID, patch: { name: 'Other' } })).toThrow(
      ProtectedProjectError
    )
    expect(() =>
      projects.update({ id: GENERAL_PROJECT_ID, patch: { status: 'archived' } })
    ).toThrow(ProtectedProjectError)

    // Same name, favourite, colour and description are fine.
    const updated = projects.update({
      id: GENERAL_PROJECT_ID,
      patch: { name: 'General', isFavorite: true, color: '#12ab34', status: 'paused' }
    })
    expect(updated.isFavorite).toBe(true)
    expect(updated.color).toBe('#12ab34')
    expect(updated.status).toBe('paused')
    expect(projects.get(GENERAL_PROJECT_ID)).not.toBeNull()
  })

  it('does not protect ordinary projects', async () => {
    const project = await projects.create({ name: 'Alpha' })
    projects.update({ id: project.id, patch: { name: 'Beta', status: 'archived' } })
    await projects.delete(project.id)
    expect(projects.get(project.id)).toBeNull()
  })
})
