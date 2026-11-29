import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import AdmZip from 'adm-zip'
import Database from 'better-sqlite3'
import { DEFAULT_SETTINGS, type AppSettings } from '@shared/schemas/settings'
import { relocateDataRoot } from '@main/services/storage/relocate-data'
import {
  BackupService,
  RESTORE_DIRECTORY,
  applyPendingRestore,
  isSafeEntryName
} from '@main/services/backup/backup-service'
import {
  buildDataPaths,
  ensureDataDirectories,
  type DataPaths
} from '@main/services/storage/data-paths'

let root: string
let paths: DataPaths
let backupSettings: AppSettings['backup']
let now: number
let service: BackupService

const write = async (relative: string, content: string) => {
  const file = join(root, relative)
  await fs.mkdir(join(file, '..'), { recursive: true })
  await fs.writeFile(file, content)
}
const read = (relative: string) => fs.readFile(join(root, relative), 'utf8')

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'notely-backup-'))
  paths = buildDataPaths(root)
  await ensureDataDirectories(paths)
  const db = new Database(paths.databaseFile)
  db.exec("CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('original')")
  db.close()
  await write('projects/p1/notes/a.md', '# Original note')
  await write('vault/credentials.enc', '{"ciphertext":"x"}')
  await write('settings/settings.json', '{"version":1}')
  await write('logs/notely.log', 'log line')
  backupSettings = { ...DEFAULT_SETTINGS.backup, retention: 2 }
  now = new Date(2026, 10, 29, 10, 0, 0).getTime()
  service = new BackupService({
    paths,
    snapshotDatabase: async (file) => {
      const live = new Database(paths.databaseFile)
      await live.backup(file)
      live.close()
    },
    settings: () => backupSettings,
    appVersion: '0.6.0',
    now: () => now
  })
})

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true })
})

describe('backup service', () => {
  it('creates a zip with manifest, database snapshot and data folders but no logs', async () => {
    const backup = await service.create()
    expect(backup.name).toBe('notely-backup-20261129-100000.zip')
    const names = new AdmZip(backup.path).getEntries().map((entry) => entry.entryName)
    expect(names).toContain('manifest.json')
    expect(names).toContain('database/notely.sqlite')
    expect(names).toContain('projects/p1/notes/a.md')
    expect(names).toContain('vault/credentials.enc')
    expect(names).toContain('settings/settings.json')
    expect(names.some((name) => name.startsWith('logs/'))).toBe(false)
    expect(await service.list()).toHaveLength(1)
  })

  it('runs automatic backups only when due and prunes beyond the retention', async () => {
    expect(await service.runAutomaticIfDue()).toBeNull()
    backupSettings = { ...backupSettings, automaticBackup: true, frequency: 'daily' }
    for (let day = 0; day < 3; day++) {
      const created = await service.runAutomaticIfDue()
      expect(created?.automatic).toBe(true)
      // Make the newest file look older than a day so the next run is due.
      await fs.utimes(created!.path, new Date(now - 2 * 86_400_000), new Date(now - 2 * 86_400_000))
      now += 1000
    }
    expect(await service.list()).toHaveLength(2)
    const fresh = await service.create()
    expect(await service.runAutomaticIfDue()).toBeNull()
    expect(fresh).toBeTruthy()
  })

  it('stages and applies a restore, keeping a safety backup', async () => {
    const backup = await service.create()
    await write('projects/p1/notes/a.md', '# Changed after backup')
    await write('projects/p2/notes/new.md', 'new project')
    const db = new Database(paths.databaseFile)
    db.exec("UPDATE t SET v = 'changed'")
    db.close()

    now += 5000
    await service.stageRestore(backup.path)
    expect(await service.hasStagedRestore()).toBe(true)
    expect((await service.list()).some((item) => item.name.includes('pre-restore'))).toBe(true)

    expect(await applyPendingRestore(paths)).toBe(true)
    expect(await read('projects/p1/notes/a.md')).toBe('# Original note')
    await expect(read('projects/p2/notes/new.md')).rejects.toThrow()
    const restored = new Database(paths.databaseFile)
    expect(restored.prepare('SELECT v FROM t').get()).toEqual({ v: 'original' })
    restored.close()
    await expect(fs.access(join(root, RESTORE_DIRECTORY))).rejects.toThrow()
    expect(await applyPendingRestore(paths)).toBe(false)
  })

  it('rejects files that are not backups or contain unsafe paths', async () => {
    const notZip = join(root, 'not-a-backup.zip')
    await fs.writeFile(notZip, 'hello')
    expect(() => service.inspect(notZip)).toThrow(/not a Notely backup/)

    const evil = new AdmZip()
    evil.addFile(
      'manifest.json',
      Buffer.from(
        JSON.stringify({
          format: 'notely-backup',
          version: 1,
          appVersion: 'x',
          createdAt: 1,
          reason: 'manual'
        })
      )
    )
    evil.addFile('database/notely.sqlite', Buffer.from('x'))
    evil.addFile('logs/evil.txt', Buffer.from('x'))
    const evilPath = join(root, 'evil.zip')
    evil.writeZip(evilPath)
    expect(() => service.inspect(evilPath)).toThrow(/unsafe paths/)

    expect(isSafeEntryName('projects/a/notes/x.md')).toBe(true)
    expect(isSafeEntryName('../outside.txt')).toBe(false)
    expect(isSafeEntryName('projects/../../x')).toBe(false)
    expect(isSafeEntryName('C:/Windows/x')).toBe(false)
    expect(isSafeEntryName('/etc/passwd')).toBe(false)
    expect(isSafeEntryName('projects\\..\\x')).toBe(false)
  })
})

describe('data directory relocation', () => {
  const snapshot = async (file: string) => {
    const live = new Database(paths.databaseFile)
    await live.backup(file)
    live.close()
  }

  it('copies the data (not logs) and writes the location pointer', async () => {
    const userData = await fs.mkdtemp(join(tmpdir(), 'notely-userdata-'))
    const target = await fs.mkdtemp(join(tmpdir(), 'notely-target-'))
    try {
      const result = await relocateDataRoot({
        paths,
        target,
        userDataPath: userData,
        snapshotDatabase: snapshot
      })
      expect(result.toLowerCase()).toBe(target.toLowerCase())
      expect(await fs.readFile(join(target, 'projects/p1/notes/a.md'), 'utf8')).toBe(
        '# Original note'
      )
      expect(await fs.readFile(join(target, 'vault/credentials.enc'), 'utf8')).toContain(
        'ciphertext'
      )
      await expect(fs.access(join(target, 'logs/notely.log'))).rejects.toThrow()
      const copied = new Database(join(target, 'database/notely.sqlite'))
      expect(copied.prepare('SELECT v FROM t').get()).toEqual({ v: 'original' })
      copied.close()
      const pointer = JSON.parse(await fs.readFile(join(userData, 'data-location.json'), 'utf8'))
      expect(pointer.root.toLowerCase()).toBe(target.toLowerCase())
      // Original data is left untouched.
      expect(await read('projects/p1/notes/a.md')).toBe('# Original note')
    } finally {
      await fs.rm(userData, { recursive: true, force: true })
      await fs.rm(target, { recursive: true, force: true })
    }
  })

  it('refuses non-empty folders and folders inside the data root', async () => {
    const userData = await fs.mkdtemp(join(tmpdir(), 'notely-userdata-'))
    const busy = await fs.mkdtemp(join(tmpdir(), 'notely-busy-'))
    await fs.writeFile(join(busy, 'something.txt'), 'x')
    try {
      await expect(
        relocateDataRoot({
          paths,
          target: busy,
          userDataPath: userData,
          snapshotDatabase: snapshot
        })
      ).rejects.toThrow(/empty folder/)
      await expect(
        relocateDataRoot({
          paths,
          target: join(root, 'inner'),
          userDataPath: userData,
          snapshotDatabase: snapshot
        })
      ).rejects.toThrow(/inside/)
      await expect(
        relocateDataRoot({
          paths,
          target: root,
          userDataPath: userData,
          snapshotDatabase: snapshot
        })
      ).rejects.toThrow(/already/)
    } finally {
      await fs.rm(userData, { recursive: true, force: true })
      await fs.rm(busy, { recursive: true, force: true })
    }
  })
})

describe('local path checks', () => {
  it('accepts drive paths and refuses UNC, device and URI paths', async () => {
    const { isSafeLocalPath } = await import('@main/services/storage/data-paths')
    expect(isSafeLocalPath(String.raw`C:\Users\me\Backups`)).toBe(true)
    expect(isSafeLocalPath('D:/data')).toBe(true)
    for (const path of [
      String.raw`\\attacker\share`,
      '//attacker/share',
      String.raw`\\?\C:\x`,
      'search-ms:query=x',
      String.raw`relative\dir`,
      ''
    ]) {
      expect(isSafeLocalPath(path), path).toBe(false)
    }
  })

  it('restores listed backups by name only', () => {
    expect(() => service.resolveByName(String.raw`..\..\evil.zip`)).toThrow(/Unknown backup/)
    expect(() => service.resolveByName(String.raw`C:\x\notely-backup-1.zip`)).toThrow(
      /Unknown backup/
    )
    expect(service.resolveByName('notely-backup-20261129-100000.zip')).toContain('backups')
  })
})
