import { execFile } from 'node:child_process'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { exists } from '@main/utils/fs-names'
import { logger } from '@main/utils/logger'

export interface PandocInfo {
  path: string
  version: string
}

export interface PandocResult {
  stdout: string
  stderr: string
}

const TIMEOUT_MS = 120_000
const MAX_BUFFER = 64 * 1024 * 1024

/**
 * Thin wrapper around the Pandoc executable.
 * Arguments are always passed as an array to `execFile` (never through a shell), so user-provided
 * file names and content can never be interpreted as commands.
 */
export class Pandoc {
  private info: PandocInfo | null = null
  private probed = false

  /** Locates Pandoc on PATH or in the usual Windows install locations. */
  async detect(): Promise<PandocInfo | null> {
    if (this.probed) return this.info
    this.probed = true
    const candidates = ['pandoc']
    const local = process.env.LOCALAPPDATA
    if (local) candidates.push(join(local, 'Pandoc', 'pandoc.exe'))
    const programFiles = process.env.ProgramFiles
    if (programFiles) candidates.push(join(programFiles, 'Pandoc', 'pandoc.exe'))
    const programFilesX86 = process.env['ProgramFiles(x86)']
    if (programFilesX86) candidates.push(join(programFilesX86, 'Pandoc', 'pandoc.exe'))

    for (const candidate of candidates) {
      if (candidate !== 'pandoc' && !(await exists(candidate))) continue
      try {
        const { stdout } = await this.exec(candidate, ['--version'])
        const version =
          stdout
            .split(/\r?\n/)[0]
            ?.replace(/^pandoc\s+/i, '')
            .trim() ?? 'unknown'
        this.info = { path: candidate, version }
        logger.info('Pandoc detected', { path: candidate, version })
        return this.info
      } catch {
        // try next candidate
      }
    }
    logger.warn('Pandoc not found; DOCX/HTML/PDF conversion disabled')
    return null
  }

  get available(): boolean {
    return this.info !== null
  }

  async run(args: string[], options: { input?: string; cwd?: string } = {}): Promise<PandocResult> {
    const info = await this.detect()
    if (!info) throw new Error('Pandoc is not installed')
    return this.exec(info.path, args, options)
  }

  /** Writes Pandoc's default reference.docx to `target` if it does not exist yet. */
  async ensureReferenceDocx(target: string): Promise<boolean> {
    if (await exists(target)) return true
    const info = await this.detect()
    if (!info) return false
    const bytes = await new Promise<Buffer>((resolvePromise, reject) => {
      execFile(
        info.path,
        ['--print-default-data-file', 'reference.docx'],
        { encoding: 'buffer', maxBuffer: MAX_BUFFER, timeout: TIMEOUT_MS, windowsHide: true },
        (error, stdout) => (error ? reject(error) : resolvePromise(stdout as Buffer))
      )
    })
    await fs.mkdir(join(target, '..'), { recursive: true })
    await fs.writeFile(target, bytes)
    return true
  }

  private exec(
    file: string,
    args: string[],
    options: { input?: string; cwd?: string } = {}
  ): Promise<PandocResult> {
    return new Promise((resolvePromise, reject) => {
      const child = execFile(
        file,
        args,
        {
          cwd: options.cwd,
          encoding: 'utf8',
          maxBuffer: MAX_BUFFER,
          timeout: TIMEOUT_MS,
          windowsHide: true
        },
        (error, stdout, stderr) => {
          if (error) {
            reject(new Error(`Pandoc failed: ${stderr || error.message}`.trim()))
            return
          }
          resolvePromise({ stdout, stderr })
        }
      )
      if (options.input !== undefined && child.stdin) {
        child.stdin.on('error', () => undefined)
        child.stdin.end(options.input, 'utf8')
      }
    })
  }
}
