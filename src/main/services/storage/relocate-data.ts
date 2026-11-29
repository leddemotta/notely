import { promises as fs } from 'node:fs'
import { basename, isAbsolute, join, resolve } from 'node:path'
import { DATA_DIRECTORIES, DATA_LOCATION_FILE_NAME } from '@shared/constants/storage'
import {
  isInsideDirectory,
  isSafeLocalPath,
  type DataPaths
} from '@main/services/storage/data-paths'
import { writeJsonFileAtomic } from '@main/utils/atomic-file'
import { logger } from '@main/utils/logger'

export class RelocateError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RelocateError'
  }
}

export interface RelocateOptions {
  paths: DataPaths
  /** Folder chosen by the user. */
  target: string
  /** `app.getPath('userData')`: where the location pointer lives. */
  userDataPath: string
  /** Writes a consistent copy of the live database to `file`. */
  snapshotDatabase: (file: string) => Promise<void>
}

/**
 * Copies the data directory to a new folder and points the app at it (applied after a restart).
 * The old copy is left in place so nothing is lost if something goes wrong; logs are not copied.
 */
export async function relocateDataRoot(options: RelocateOptions): Promise<string> {
  const { paths, userDataPath } = options
  if (!isAbsolute(options.target) || !isSafeLocalPath(options.target)) {
    throw new RelocateError('Choose a folder on a local drive')
  }
  const target = resolve(options.target)
  const current = resolve(paths.root)
  if (target.toLowerCase() === current.toLowerCase()) {
    throw new RelocateError('This is already the data directory')
  }
  if (isInsideDirectory(current, target) || isInsideDirectory(target, current)) {
    throw new RelocateError(
      'The new folder cannot be inside the current data directory (or contain it)'
    )
  }
  const stat = await fs.stat(target).catch(() => null)
  if (stat && !stat.isDirectory()) throw new RelocateError('The target is not a folder')
  if (stat) {
    const entries = (await fs.readdir(target)).filter((name) => !name.startsWith('.'))
    if (entries.length > 0) throw new RelocateError('Choose an empty folder')
  }
  await fs.mkdir(target, { recursive: true })

  for (const [key, relative] of Object.entries(DATA_DIRECTORIES)) {
    if (key === 'logs' || key === 'favicons' || key === 'database') continue
    const source = join(current, relative)
    const exists = await fs.stat(source).catch(() => null)
    if (exists?.isDirectory()) {
      await fs.cp(source, join(target, relative), { recursive: true, errorOnExist: false })
    }
  }
  const databaseDir = join(target, DATA_DIRECTORIES.database)
  await fs.mkdir(databaseDir, { recursive: true })
  await options.snapshotDatabase(join(databaseDir, basename(paths.databaseFile)))

  const pointer = join(userDataPath, DATA_LOCATION_FILE_NAME)
  if (target.toLowerCase() === resolve(userDataPath).toLowerCase()) {
    await fs.rm(pointer, { force: true })
  } else {
    await writeJsonFileAtomic(pointer, { root: target })
  }
  logger.info('Data directory relocated', { from: current, to: target })
  return target
}
