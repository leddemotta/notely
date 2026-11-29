import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  buildDataPaths,
  ensureDataDirectories,
  isInsideDirectory,
  measureDirectory,
  resolveDataRoot
} from '@main/services/storage/data-paths'
import { pathExists, writeFileAtomic, writeJsonFileAtomic } from '@main/utils/atomic-file'

let userData: string

beforeEach(async () => {
  userData = await fs.mkdtemp(join(tmpdir(), 'notely-userdata-'))
})

afterEach(async () => {
  await fs.rm(userData, { recursive: true, force: true })
})

describe('data paths', () => {
  it('uses userData as the default root', async () => {
    expect(await resolveDataRoot(userData)).toBe(userData)
  })

  it('honours a valid custom location and ignores an invalid one', async () => {
    const custom = join(userData, 'custom-root')
    await fs.mkdir(custom)
    await writeJsonFileAtomic(join(userData, 'data-location.json'), { root: custom })
    expect(await resolveDataRoot(userData)).toBe(custom)

    await writeJsonFileAtomic(join(userData, 'data-location.json'), {
      root: join(userData, 'missing')
    })
    expect(await resolveDataRoot(userData)).toBe(userData)

    await fs.writeFile(join(userData, 'data-location.json'), 'garbage', 'utf8')
    expect(await resolveDataRoot(userData)).toBe(userData)
  })

  it('creates the documented directory structure', async () => {
    const paths = buildDataPaths(userData)
    await ensureDataDirectories(paths)
    for (const relative of [
      'database',
      'projects',
      'vault',
      'bookmarks/favicons',
      'templates',
      'history',
      'backups',
      'settings',
      'logs'
    ]) {
      expect(await pathExists(join(userData, relative))).toBe(true)
    }
    expect(paths.databaseFile).toBe(join(userData, 'database', 'notely.sqlite'))
    expect(paths.settingsFile).toBe(join(userData, 'settings', 'settings.json'))
  })

  it('detects path traversal attempts', () => {
    const root = join(userData, 'projects')
    expect(isInsideDirectory(root, join(root, 'abc', 'notes', 'x.md'))).toBe(true)
    expect(isInsideDirectory(root, root)).toBe(true)
    expect(isInsideDirectory(root, join(root, '..', 'vault', 'credentials.enc'))).toBe(false)
    expect(isInsideDirectory(root, `${root}-evil`)).toBe(false)
  })

  it('measures directory usage recursively', async () => {
    await fs.mkdir(join(userData, 'a', 'b'), { recursive: true })
    await fs.writeFile(join(userData, 'a', 'one.txt'), 'hello')
    await fs.writeFile(join(userData, 'a', 'b', 'two.txt'), 'world!')
    const usage = await measureDirectory(join(userData, 'a'))
    expect(usage).toEqual({ bytes: 11, files: 2 })
    expect(await measureDirectory(join(userData, 'missing'))).toEqual({ bytes: 0, files: 0 })
  })
})

describe('writeFileAtomic', () => {
  it('writes the content and leaves no temporary files behind', async () => {
    const target = join(userData, 'nested', 'file.txt')
    await writeFileAtomic(target, 'first')
    await writeFileAtomic(target, 'second')
    expect(await fs.readFile(target, 'utf8')).toBe('second')
    expect(await fs.readdir(join(userData, 'nested'))).toEqual(['file.txt'])
  })
})
