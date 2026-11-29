import { promises as fs } from 'node:fs'
import { relative, sep } from 'node:path'
import chokidar, { type FSWatcher } from 'chokidar'
import { NOTE_FILE_EXTENSION } from '@shared/constants/storage'
import type { ExternalChangeEvent } from '@shared/schemas/notes'
import type { NoteService } from '@main/services/notes/note-service'
import { sha256 } from '@main/utils/hash'
import { toPosix } from '@main/utils/fs-names'
import { logger } from '@main/utils/logger'

export type ExternalChangeListener = (event: ExternalChangeEvent) => void

/**
 * Watches every project's `notes/` directory and reports Markdown files that were modified or
 * removed outside Notely. Writes performed by Notely itself are filtered out through
 * `NoteService.recentWrites`.
 */
export class NoteWatcher {
  private watcher: FSWatcher | null = null
  private readonly listeners = new Set<ExternalChangeListener>()

  constructor(
    private readonly projectsDir: string,
    private readonly notes: NoteService
  ) {}

  start(): void {
    if (this.watcher) return
    this.watcher = chokidar.watch(this.projectsDir, {
      ignoreInitial: true,
      persistent: true,
      depth: 12,
      awaitWriteFinish: { stabilityThreshold: 400, pollInterval: 100 },
      ignored: (path, stats) => {
        if (stats?.isFile()) return !path.endsWith(NOTE_FILE_EXTENSION)
        const rel = toPosix(relative(this.projectsDir, path))
        if (rel === '' || rel === '.') return false
        const segments = rel.split('/')
        // Only `<projectId>/notes/**` is interesting.
        return segments.length >= 2 && segments[1] !== 'notes'
      }
    })
    this.watcher.on('change', (path) => void this.handle(path, 'modified'))
    this.watcher.on('unlink', (path) => void this.handle(path, 'deleted'))
    this.watcher.on('error', (error) => logger.warn('Note watcher error', { error: String(error) }))
    logger.info('Note watcher started')
  }

  async stop(): Promise<void> {
    await this.watcher?.close()
    this.watcher = null
  }

  /** Stops watching a directory (and everything inside) so it can be renamed or moved. */
  async release(path: string): Promise<void> {
    if (!this.watcher) return
    await this.watcher.unwatch(path)
    // Windows closes the native handles asynchronously.
    await new Promise((resolveWait) => setTimeout(resolveWait, 50))
  }

  /** Watches a directory again (after a rename, or when a move failed). */
  restore(path: string): void {
    this.watcher?.add(path)
  }

  subscribe(listener: ExternalChangeListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private async handle(absolutePath: string, kind: 'modified' | 'deleted'): Promise<void> {
    if (this.notes.recentWrites.wasRecent(absolutePath)) return
    const rel = relative(this.projectsDir, absolutePath).split(sep)
    if (rel.length < 3 || rel[1] !== 'notes') return
    const projectId = rel[0]
    const filePath = toPosix(rel.slice(2).join('/'))
    const note = this.notes.findByPath(projectId, filePath)
    if (!note || note.deletedAt) return

    if (kind === 'deleted') {
      this.emit({ projectId, noteId: note.id, kind: 'deleted' })
      return
    }
    try {
      const content = await fs.readFile(absolutePath, 'utf8')
      if (sha256(content) === note.contentHash) return
      this.emit({ projectId, noteId: note.id, kind: 'modified' })
    } catch {
      // File vanished between events; the unlink handler will deal with it.
    }
  }

  private emit(event: ExternalChangeEvent): void {
    logger.debug('External note change', { ...event })
    for (const listener of this.listeners) listener(event)
  }
}
