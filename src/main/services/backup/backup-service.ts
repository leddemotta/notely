import { promises as fs } from 'node:fs'
import { basename, join, posix } from 'node:path'
import { randomBytes } from 'node:crypto'
import AdmZip from 'adm-zip'
import { z } from 'zod'
import type { BackupInfo } from '@shared/schemas/backup'
import type { AppSettings } from '@shared/schemas/settings'
import type { DataPaths } from '@main/services/storage/data-paths'
import { isInsideDirectory, isSafeLocalDirectory } from '@main/services/storage/data-paths'
import { pathExists } from '@main/utils/atomic-file'
import { logger } from '@main/utils/logger'

/**
 * Full local backups (zip): a consistent SQLite snapshot, the Markdown notes and assets, the
 * encrypted vault files (still encrypted), bookmarks/favicons, templates, note history, trash and
 * settings. Logs and other backups are excluded.
 *
 * Restoring is two-step: the archive is validated and extracted into `<root>/.restore-pending`
 * (after a safety backup of the current data), then applied on the next start before the database
 * is opened.
 */

export const BACKUP_PREFIX = 'notely-backup-'
export const RESTORE_DIRECTORY = '.restore-pending'
const READY_MARKER = 'RESTORE_READY'
const MANIFEST = 'manifest.json'

/** Directories copied as-is (relative to the data root). */
export const BACKUP_DIRECTORIES = [
  'projects',
  'vault',
  'bookmarks',
  'templates',
  'history',
  'trash',
  'attachments'
] as const
const ALLOWED_PREFIXES = [...BACKUP_DIRECTORIES, 'database', 'settings']

const manifestSchema = z.object({
  format: z.literal('notely-backup'),
  version: z.literal(1),
  appVersion: z.string(),
  createdAt: z.number(),
  reason: z.enum(['manual', 'automatic', 'pre-restore'])
})
type Manifest = z.infer<typeof manifestSchema>

const FREQUENCY_MS = {
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
  monthly: 30 * 24 * 60 * 60 * 1000
} as const

export class BackupError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BackupError'
  }
}

export interface BackupServiceOptions {
  paths: DataPaths
  /** Writes a consistent copy of the live database to `file` (better-sqlite3 `backup`). */
  snapshotDatabase: (file: string) => Promise<void>
  settings: () => AppSettings['backup']
  appVersion: string
  now?: () => number
}

function stamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(
    date.getHours()
  )}${pad(date.getMinutes())}${pad(date.getSeconds())}`
}

/** Rejects absolute paths, traversal and anything outside the known top-level folders. */
export function isSafeEntryName(name: string): boolean {
  if (name.length === 0 || name.includes('\0') || name.includes('\\')) return false
  if (name.startsWith('/') || /^[a-zA-Z]:/.test(name)) return false
  const normalized = posix.normalize(name)
  if (normalized.startsWith('..') || normalized.split('/').includes('..')) return false
  if (normalized === MANIFEST) return true
  const top = normalized.split('/')[0]
  return ALLOWED_PREFIXES.includes(top)
}

export class BackupService {
  private readonly now: () => number
  private running: Promise<BackupInfo> | null = null

  constructor(private readonly options: BackupServiceOptions) {
    this.now = options.now ?? Date.now
  }

  /** The configured backup folder when it is a safe local directory, else the default one. */
  directory(): string {
    const location = this.options.settings().location
    return location && isSafeLocalDirectory(location)
      ? location
      : this.options.paths.directories.backups
  }

  /** Resolves a backup listed in the backup folder by file name (no arbitrary paths). */
  resolveByName(name: string): string {
    if (!/^notely-backup-[A-Za-z0-9-]+\.zip$/.test(name)) {
      throw new BackupError('Unknown backup')
    }
    return join(this.directory(), name)
  }

  async list(): Promise<BackupInfo[]> {
    const directory = this.directory()
    const names = await fs.readdir(directory).catch(() => [] as string[])
    const result: BackupInfo[] = []
    for (const name of names) {
      if (!name.startsWith(BACKUP_PREFIX) || !name.endsWith('.zip')) continue
      const file = join(directory, name)
      const stat = await fs.stat(file).catch(() => null)
      if (!stat?.isFile()) continue
      result.push({
        name,
        path: file,
        sizeBytes: stat.size,
        createdAt: Math.round(stat.mtimeMs),
        automatic: name.includes('-auto')
      })
    }
    return result.sort((a, b) => b.createdAt - a.createdAt)
  }

  /** Creates a backup. Concurrent calls share the same run. */
  create(reason: Manifest['reason'] = 'manual'): Promise<BackupInfo> {
    if (!this.running) {
      this.running = this.doCreate(reason).finally(() => {
        this.running = null
      })
    }
    return this.running
  }

  private async doCreate(reason: Manifest['reason']): Promise<BackupInfo> {
    const { paths } = this.options
    const directory = this.directory()
    await fs.mkdir(directory, { recursive: true })
    const work = join(paths.root, `.backup-work-${randomBytes(4).toString('hex')}`)
    await fs.mkdir(work, { recursive: true })
    try {
      const snapshot = join(work, basename(paths.databaseFile))
      await this.options.snapshotDatabase(snapshot)

      const zip = new AdmZip()
      const manifest: Manifest = {
        format: 'notely-backup',
        version: 1,
        appVersion: this.options.appVersion,
        createdAt: this.now(),
        reason
      }
      zip.addFile(MANIFEST, Buffer.from(JSON.stringify(manifest, null, 2)))
      zip.addLocalFile(snapshot, 'database')
      for (const name of BACKUP_DIRECTORIES) {
        const source = join(paths.root, name)
        if (await pathExists(source)) zip.addLocalFolder(source, name)
      }
      if (await pathExists(paths.settingsFile)) zip.addLocalFile(paths.settingsFile, 'settings')

      const suffix =
        reason === 'automatic' ? '-auto' : reason === 'pre-restore' ? '-pre-restore' : ''
      const name = `${BACKUP_PREFIX}${stamp(new Date(this.now()))}${suffix}.zip`
      const target = join(directory, name)
      const temporary = `${target}.${randomBytes(4).toString('hex')}.tmp`
      await zip.writeZipPromise(temporary)
      await fs.rename(temporary, target)
      const stat = await fs.stat(target)
      logger.info('Backup created', { name, bytes: stat.size, reason })
      if (reason === 'automatic') await this.prune()
      return {
        name,
        path: target,
        sizeBytes: stat.size,
        createdAt: Math.round(stat.mtimeMs),
        automatic: reason === 'automatic'
      }
    } finally {
      await fs.rm(work, { recursive: true, force: true })
    }
  }

  /** Keeps the newest `retention` backups and deletes the rest. */
  async prune(): Promise<number> {
    const retention = this.options.settings().retention
    const backups = await this.list()
    const stale = backups.slice(retention)
    for (const backup of stale) await fs.rm(backup.path, { force: true })
    return stale.length
  }

  /** Runs an automatic backup when enabled and the last one is older than the frequency. */
  async runAutomaticIfDue(): Promise<BackupInfo | null> {
    const settings = this.options.settings()
    if (!settings.automaticBackup) return null
    const latest = (await this.list())[0]
    if (latest && this.now() - latest.createdAt < FREQUENCY_MS[settings.frequency]) return null
    return this.create('automatic')
  }

  /** Validates an archive without extracting it; returns its manifest. */
  inspect(archive: string): Manifest {
    let zip: AdmZip
    try {
      zip = new AdmZip(archive)
    } catch {
      throw new BackupError('This file is not a Notely backup')
    }
    const manifestEntry = zip.getEntry(MANIFEST)
    if (!manifestEntry) throw new BackupError('This file is not a Notely backup')
    const parsed = manifestSchema.safeParse(
      (() => {
        try {
          return JSON.parse(manifestEntry.getData().toString('utf8')) as unknown
        } catch {
          return null
        }
      })()
    )
    if (!parsed.success) throw new BackupError('This file is not a Notely backup')
    const entries = zip.getEntries()
    if (!entries.some((entry) => entry.entryName.startsWith('database/'))) {
      throw new BackupError('The backup has no database')
    }
    for (const entry of entries) {
      if (!isSafeEntryName(entry.entryName)) {
        throw new BackupError('The backup contains unsafe paths')
      }
    }
    return parsed.data
  }

  /**
   * Validates the archive, makes a safety backup of the current data and extracts the archive into
   * the staging directory. The restore is applied on the next start.
   */
  async stageRestore(archive: string): Promise<Manifest> {
    const manifest = this.inspect(archive)
    await this.create('pre-restore')
    const staging = join(this.options.paths.root, RESTORE_DIRECTORY)
    await fs.rm(staging, { recursive: true, force: true })
    await fs.mkdir(staging, { recursive: true })
    const zip = new AdmZip(archive)
    for (const entry of zip.getEntries()) {
      if (entry.isDirectory) continue
      const target = join(staging, ...posix.normalize(entry.entryName).split('/'))
      if (!isInsideDirectory(staging, target))
        throw new BackupError('The backup contains unsafe paths')
      await fs.mkdir(join(target, '..'), { recursive: true })
      await fs.writeFile(target, entry.getData())
    }
    await fs.writeFile(join(staging, READY_MARKER), String(this.now()))
    logger.info('Restore staged', { createdAt: manifest.createdAt })
    return manifest
  }

  async cancelStagedRestore(): Promise<void> {
    await fs.rm(join(this.options.paths.root, RESTORE_DIRECTORY), { recursive: true, force: true })
  }

  async hasStagedRestore(): Promise<boolean> {
    return pathExists(join(this.options.paths.root, RESTORE_DIRECTORY, READY_MARKER))
  }
}

/**
 * Applies a staged restore. Must run at startup before the database is opened. Returns true when a
 * restore was applied.
 */
export async function applyPendingRestore(paths: DataPaths): Promise<boolean> {
  const staging = join(paths.root, RESTORE_DIRECTORY)
  if (!(await pathExists(join(staging, READY_MARKER)))) {
    if (await pathExists(staging)) await fs.rm(staging, { recursive: true, force: true })
    return false
  }
  for (const name of BACKUP_DIRECTORIES) {
    const current = join(paths.root, name)
    const staged = join(staging, name)
    await fs.rm(current, { recursive: true, force: true })
    if (await pathExists(staged)) await fs.rename(staged, current)
    else await fs.mkdir(current, { recursive: true })
  }
  const stagedDatabase = join(staging, 'database', basename(paths.databaseFile))
  if (await pathExists(stagedDatabase)) {
    for (const suffix of ['', '-wal', '-shm']) {
      await fs.rm(`${paths.databaseFile}${suffix}`, { force: true })
    }
    await fs.mkdir(paths.directories.database, { recursive: true })
    await fs.rename(stagedDatabase, paths.databaseFile)
  }
  const stagedSettings = join(staging, 'settings', basename(paths.settingsFile))
  if (await pathExists(stagedSettings)) {
    await fs.mkdir(paths.directories.settings, { recursive: true })
    await fs.rm(paths.settingsFile, { force: true })
    await fs.rename(stagedSettings, paths.settingsFile)
  }
  await fs.rm(staging, { recursive: true, force: true })
  logger.info('Backup restored')
  return true
}
