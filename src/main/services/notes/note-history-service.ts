import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { LIMITS } from '@shared/constants/storage'
import type { NoteVersion } from '@shared/schemas/notes'
import type { NoteVersion as NoteVersionRow } from '@main/database/schemas'
import { NoteRepository } from '@main/repositories/note-repository'
import { NotePaths } from '@main/services/notes/note-paths'
import { writeFileAtomic } from '@main/utils/atomic-file'
import { sha256 } from '@main/utils/hash'
import { timestampSlug } from '@main/utils/fs-names'

export type VersionReason = NoteVersionRow['reason']

/**
 * Keeps snapshots of note content under `history/{noteId}/`.
 * Manual saves, imports and restores always create a snapshot; autosaves are coalesced so the
 * history does not fill up with one version per keystroke burst.
 */
export class NoteHistoryService {
  constructor(
    private readonly notes: NoteRepository,
    private readonly paths: NotePaths
  ) {}

  list(noteId: string): NoteVersion[] {
    return this.notes.listVersions(noteId).map((row) => this.toDto(row))
  }

  async read(versionId: string): Promise<{ id: string; content: string; createdAt: number }> {
    const version = this.notes.getVersion(versionId)
    if (!version) throw new Error(`Version ${versionId} not found`)
    const content = await fs.readFile(this.absolutePath(version), 'utf8')
    return { id: version.id, content, createdAt: version.createdAt.getTime() }
  }

  getRow(versionId: string): NoteVersionRow | null {
    return this.notes.getVersion(versionId)
  }

  /**
   * Stores a snapshot when the policy allows it. Returns true when a version was written.
   */
  async snapshot(noteId: string, content: string, reason: VersionReason): Promise<boolean> {
    const hash = sha256(content)
    const existing = this.notes.listVersions(noteId)
    const latest = existing[0]
    if (latest && latest.contentHash === hash) return false
    if (reason === 'autosave' && latest) {
      const age = Date.now() - latest.createdAt.getTime()
      if (age < LIMITS.autosaveSnapshotIntervalMs) return false
    }

    const directory = this.paths.historyDir(noteId)
    await fs.mkdir(directory, { recursive: true })
    const fileName = `${timestampSlug()}-${reason}.md`
    await writeFileAtomic(join(directory, fileName), content)
    this.notes.insertVersion({
      id: randomUUID(),
      noteId,
      filePath: `${noteId}/${fileName}`,
      sizeBytes: Buffer.byteLength(content, 'utf8'),
      contentHash: hash,
      reason
    })
    await this.prune(noteId)
    return true
  }

  async removeAll(noteId: string): Promise<void> {
    const versions = this.notes.listVersions(noteId)
    this.notes.deleteVersions(versions.map((version) => version.id))
    await fs.rm(this.paths.historyDir(noteId), { recursive: true, force: true })
  }

  private async prune(noteId: string): Promise<void> {
    const versions = this.notes.listVersions(noteId)
    const excess = versions.slice(LIMITS.noteVersionsPerNote)
    if (excess.length === 0) return
    for (const version of excess) {
      await fs.rm(this.absolutePath(version), { force: true })
    }
    this.notes.deleteVersions(excess.map((version) => version.id))
  }

  private absolutePath(version: NoteVersionRow): string {
    return join(this.paths.historyDir(version.noteId), ...version.filePath.split('/').slice(1))
  }

  private toDto(row: NoteVersionRow): NoteVersion {
    return {
      id: row.id,
      noteId: row.noteId,
      sizeBytes: row.sizeBytes,
      contentHash: row.contentHash,
      reason: row.reason,
      createdAt: row.createdAt.getTime()
    }
  }
}
