import { promises as fs } from 'node:fs'

/**
 * Lets the file watcher release (and later restore) its handles on a directory. On Windows an
 * open watch handle makes renaming that directory fail with EPERM.
 */
export interface HandleReleaser {
  release(path: string): Promise<void>
  restore(path: string): void
}

export const noopReleaser: HandleReleaser = {
  release: async () => undefined,
  restore: () => undefined
}

const TRANSIENT = new Set(['EPERM', 'EBUSY', 'EACCES', 'ENOTEMPTY'])

const wait = (ms: number) => new Promise((resolveWait) => setTimeout(resolveWait, ms))

/**
 * Renames `source` to `target`, first asking the watcher to let go of `source`, and retrying a
 * few times on Windows lock errors (antivirus, search indexer, a just-closed handle).
 */
export async function movePath(
  source: string,
  target: string,
  releaser: HandleReleaser = noopReleaser,
  attempts = 6
): Promise<void> {
  await releaser.release(source)
  let lastError: unknown
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      await fs.rename(source, target)
      return
    } catch (error) {
      lastError = error
      const code = (error as NodeJS.ErrnoException).code ?? ''
      if (!TRANSIENT.has(code)) break
      await wait(50 * 2 ** attempt)
    }
  }
  releaser.restore(source)
  throw lastError
}
