import { randomUUID } from 'node:crypto'
import type {
  CreateQuickNoteInput,
  QuickNote,
  TransferQuickNoteToNoteInput,
  TransferQuickNoteToNoteResult,
  UpdateQuickNoteInput
} from '@shared/schemas/quick-notes'
import type { QuickNote as QuickNoteRow } from '@main/database/schemas'
import { ProjectRepository } from '@main/repositories/project-repository'
import { QuickNoteRepository } from '@main/repositories/quick-note-repository'
import { NoteError, NoteService } from '@main/services/notes/note-service'

export class QuickNoteError extends Error {
  constructor(
    readonly code: 'NOT_FOUND' | 'INVALID',
    message: string
  ) {
    super(message)
    this.name = 'QuickNoteError'
  }
}

export class QuickNoteService {
  constructor(
    private readonly repo: QuickNoteRepository,
    private readonly projects: ProjectRepository,
    private readonly notes: NoteService
  ) {}

  list(): QuickNote[] {
    return this.repo.list().map(toDto)
  }

  create(input: CreateQuickNoteInput): QuickNote {
    const projectId = input.projectId ?? null
    if (projectId && !this.projects.get(projectId)) {
      throw new QuickNoteError('NOT_FOUND', 'Project not found')
    }
    const row = this.repo.insert({
      id: randomUUID(),
      content: input.content ?? '',
      projectId,
      sortOrder: this.repo.nextSortOrder()
    })
    return toDto(row)
  }

  update(input: UpdateQuickNoteInput): QuickNote {
    const existing = this.repo.get(input.id)
    if (!existing) throw new QuickNoteError('NOT_FOUND', 'Quick note not found')
    if (input.patch.projectId && !this.projects.get(input.patch.projectId)) {
      throw new QuickNoteError('NOT_FOUND', 'Project not found')
    }
    const updated = this.repo.update(input.id, {
      ...(input.patch.content !== undefined ? { content: input.patch.content } : {}),
      ...(input.patch.projectId !== undefined ? { projectId: input.patch.projectId } : {})
    })
    if (!updated) throw new QuickNoteError('NOT_FOUND', 'Quick note not found')
    return toDto(updated)
  }

  delete(id: string): void {
    const existing = this.repo.get(id)
    if (!existing) throw new QuickNoteError('NOT_FOUND', 'Quick note not found')
    this.repo.delete(id)
  }

  async transferToNote(
    input: TransferQuickNoteToNoteInput
  ): Promise<TransferQuickNoteToNoteResult> {
    const quickNote = this.repo.get(input.id)
    if (!quickNote) throw new QuickNoteError('NOT_FOUND', 'Quick note not found')

    const text = quickNote.content.trim()
    if (text.length === 0) {
      throw new QuickNoteError('INVALID', 'Quick note content cannot be empty')
    }

    if (!this.projects.get(input.projectId)) {
      throw new QuickNoteError('NOT_FOUND', 'Project not found')
    }

    let note
    try {
      if (input.noteId) {
        const target = this.notes.get(input.noteId)
        if (!target || target.deletedAt !== null || target.projectId !== input.projectId) {
          throw new QuickNoteError('NOT_FOUND', 'Target note not found in this project')
        }
        const current = await this.notes.read(input.noteId)
        const base = current.content.trimEnd()
        const merged = base.length > 0 ? `${base}\n\n${text}\n` : `${text}\n`
        await this.notes.save({
          id: input.noteId,
          content: merged,
          baseHash: current.hash,
          reason: 'manual',
          force: true
        })
        note = this.notes.get(input.noteId) ?? target
      } else {
        const firstLine = text.split(/\r?\n/)[0]?.trim() ?? ''
        const derivedTitle = firstLine.slice(0, 80).trim() || 'Quick note'
        const title = input.newNoteTitle?.trim() || derivedTitle
        note = await this.notes.create({
          projectId: input.projectId,
          folderId: null,
          title,
          content: `${text}\n`,
          reason: 'manual'
        })
      }
    } catch (error) {
      if (error instanceof QuickNoteError) throw error
      if (error instanceof NoteError) {
        throw new QuickNoteError(
          error.code === 'NOT_FOUND' ? 'NOT_FOUND' : 'INVALID',
          error.message
        )
      }
      throw error
    }

    const removeAfterTransfer = input.removeAfterTransfer ?? true
    if (removeAfterTransfer) {
      this.repo.delete(input.id)
    }

    return { note, removed: removeAfterTransfer }
  }
}

function toDto(row: QuickNoteRow): QuickNote {
  return {
    id: row.id,
    content: row.content,
    projectId: row.projectId,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime()
  }
}
