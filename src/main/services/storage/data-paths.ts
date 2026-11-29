import { promises as fs, statSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import { z } from 'zod'
import {
  DATABASE_FILE_NAME,
  DATA_DIRECTORIES,
  DATA_LOCATION_FILE_NAME,
  SETTINGS_FILE_NAME,
  type DataDirectoryKey
} from '@shared/constants/storage'
import { readJsonFile } from '@main/utils/atomic-file'

export interface DataPaths {
  /** Root of all persistent data (defaults to `app.getPath('userData')`). */
  root: string
  directories: Record<DataDirectoryKey, string>
  databaseFile: string
  settingsFile: string
}

const dataLocationSchema = z.object({ root: z.string().min(1) })

/**
 * Resolves the data root. The user may relocate the data directory; the pointer to that custom
 * location is stored in `<userData>/data-location.json` so it can always be found at startup.
 */
export async function resolveDataRoot(userDataPath: string): Promise<string> {
  const pointer = await readJsonFile(join(userDataPath, DATA_LOCATION_FILE_NAME)).catch(
    () => undefined
  )
  const parsed = dataLocationSchema.safeParse(pointer)
  if (parsed.success && isAbsolute(parsed.data.root)) {
    try {
      const stat = await fs.stat(parsed.data.root)
      if (stat.isDirectory()) return resolve(parsed.data.root)
    } catch {
      // Custom location unavailable (e.g. removable drive): fall back to the default.
    }
  }
  return resolve(userDataPath)
}

export function buildDataPaths(root: string): DataPaths {
  const directories = Object.fromEntries(
    Object.entries(DATA_DIRECTORIES).map(([key, relative]) => [key, join(root, relative)])
  ) as Record<DataDirectoryKey, string>
  return {
    root,
    directories,
    databaseFile: join(directories.database, DATABASE_FILE_NAME),
    settingsFile: join(directories.settings, SETTINGS_FILE_NAME)
  }
}

export async function ensureDataDirectories(paths: DataPaths): Promise<void> {
  await Promise.all(
    Object.values(paths.directories).map((directory) => fs.mkdir(directory, { recursive: true }))
  )
}

/**
 * True for an absolute, local directory path: no UNC/device paths (`\\server\share`, `\\?\`),
 * no URI schemes and, on Windows, a drive letter. Used for user-chosen folders before writing to
 * them or handing them to the shell.
 */
export function isSafeLocalPath(path: string): boolean {
  if (!path || path.includes('\0') || !isAbsolute(path)) return false
  if (/^[\\/]{2}/.test(path)) return false
  if (process.platform === 'win32') return /^[a-zA-Z]:[\\/]/.test(path)
  return !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(path)
}

/** `isSafeLocalPath` and the path currently is a directory. */
export function isSafeLocalDirectory(path: string): boolean {
  if (!isSafeLocalPath(path)) return false
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

/** Guards against path traversal: `candidate` must stay inside `root`. */
export function isInsideDirectory(root: string, candidate: string): boolean {
  const normalizedRoot = resolve(root)
  const normalizedCandidate = resolve(candidate)
  if (normalizedCandidate === normalizedRoot) return true
  const prefix =
    normalizedRoot.endsWith('\\') || normalizedRoot.endsWith('/')
      ? normalizedRoot
      : `${normalizedRoot}${process.platform === 'win32' ? '\\' : '/'}`
  return normalizedCandidate.toLowerCase().startsWith(prefix.toLowerCase())
}

export interface DirectoryUsage {
  bytes: number
  files: number
}

export async function measureDirectory(directory: string): Promise<DirectoryUsage> {
  let bytes = 0
  let files = 0
  async function walk(current: string): Promise<void> {
    let entries: import('node:fs').Dirent[]
    try {
      entries = await fs.readdir(current, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const fullPath = join(current, entry.name)
      if (entry.isDirectory()) await walk(fullPath)
      else if (entry.isFile()) {
        try {
          const stat = await fs.stat(fullPath)
          bytes += stat.size
          files += 1
        } catch {
          // Skip files that vanished mid-walk.
        }
      }
    }
  }
  await walk(directory)
  return { bytes, files }
}
