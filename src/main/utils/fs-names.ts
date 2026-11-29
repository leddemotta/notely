import { promises as fs } from 'node:fs'
import { basename, extname, join } from 'node:path'

// eslint-disable-next-line no-control-regex
const INVALID_CHARS = /[<>:"/\\|?*\u0000-\u001f]/g
const RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

/**
 * Turns a user-facing title into a safe, readable file or directory name.
 * Keeps letters (including accented ones), digits, spaces, dashes and underscores.
 */
export function toSafeName(input: string, fallback = 'untitled'): string {
  let name = input
    .normalize('NFC')
    .replace(INVALID_CHARS, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '')
    .slice(0, 120)
    .trim()
  if (name.length === 0 || RESERVED_NAMES.test(name)) name = fallback
  return name
}

/** Returns a file name inside `directory` that does not exist yet, adding ` (2)`, ` (3)`… if needed. */
export async function uniqueFileName(
  directory: string,
  desired: string,
  options: { exclude?: string } = {}
): Promise<string> {
  const extension = extname(desired)
  const stem = basename(desired, extension)
  let candidate = desired
  let counter = 2
  while (await exists(join(directory, candidate))) {
    if (options.exclude && candidate === options.exclude) return candidate
    candidate = `${stem} (${counter})${extension}`
    counter += 1
  }
  return candidate
}

export async function exists(path: string): Promise<boolean> {
  try {
    await fs.access(path)
    return true
  } catch {
    return false
  }
}

/** Posix-style relative path (`/` separators) used for values stored in the database. */
export function toPosix(path: string): string {
  return path.replace(/\\/g, '/')
}

/** Joins posix segments, dropping empty ones. */
export function joinPosix(...segments: Array<string | null | undefined>): string {
  return segments.filter((segment): segment is string => !!segment && segment.length > 0).join('/')
}

export function timestampSlug(date = new Date()): string {
  return date.toISOString().replace(/[:.]/g, '-')
}
