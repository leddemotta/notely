import { and, asc, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import type { NotelyDatabase } from '@main/database/client'
import {
  noteVersions,
  notes,
  type Note as NoteRow,
  type NoteVersion as NoteVersionRow
} from '@main/database/schemas'

export interface NoteInsert {
  id: string
  projectId: string
  folderId: string | null
  title: string
  filePath: string
  contentHash: string
  sortOrder: number
}

export type NotePatch = Partial<
  Pick<
    NoteRow,
    | 'title'
    | 'folderId'
    | 'filePath'
    | 'contentHash'
    | 'isFavorite'
    | 'isPinned'
    | 'sortOrder'
    | 'deletedAt'
  >
>

export interface SearchHitRow {
  noteId: string
  title: string
  snippet: string
  matchedIn: 'title' | 'content'
}

export class NoteRepository {
  constructor(private readonly db: NotelyDatabase) {}

  listByProject(projectId: string, deleted = false): NoteRow[] {
    return this.db
      .select()
      .from(notes)
      .where(
        and(
          eq(notes.projectId, projectId),
          deleted ? isNotNull(notes.deletedAt) : isNull(notes.deletedAt)
        )
      )
      .orderBy(desc(notes.isPinned), asc(notes.sortOrder), asc(notes.title))
      .all()
  }

  listByFolder(folderIds: string[]): NoteRow[] {
    if (folderIds.length === 0) return []
    return this.db.select().from(notes).where(inArray(notes.folderId, folderIds)).all()
  }

  get(id: string): NoteRow | null {
    return this.db.select().from(notes).where(eq(notes.id, id)).get() ?? null
  }

  findByPath(projectId: string, filePath: string): NoteRow | null {
    return (
      this.db
        .select()
        .from(notes)
        .where(and(eq(notes.projectId, projectId), eq(notes.filePath, filePath)))
        .get() ?? null
    )
  }

  insert(values: NoteInsert): NoteRow {
    this.db.insert(notes).values(values).run()
    return this.get(values.id)!
  }

  update(id: string, patch: NotePatch): NoteRow | null {
    const clean = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined)
    )
    if (Object.keys(clean).length > 0) {
      this.db
        .update(notes)
        .set({ ...clean, updatedAt: new Date() })
        .where(eq(notes.id, id))
        .run()
    }
    return this.get(id)
  }

  delete(id: string): void {
    this.db.delete(notes).where(eq(notes.id, id)).run()
  }

  nextSortOrder(projectId: string): number {
    const row = this.db
      .select({ value: sql<number>`coalesce(max(${notes.sortOrder}), -1) + 1` })
      .from(notes)
      .where(eq(notes.projectId, projectId))
      .get()
    return row?.value ?? 0
  }

  setOrders(orderedIds: string[]): void {
    this.db.transaction((tx) => {
      orderedIds.forEach((id, index) => {
        tx.update(notes).set({ sortOrder: index }).where(eq(notes.id, id)).run()
      })
    })
  }

  // ---- Full-text search (standalone FTS5 table maintained by the note service) ----

  upsertSearchIndex(noteId: string, projectId: string, title: string, content: string): void {
    this.db.run(sql`DELETE FROM notes_fts WHERE note_id = ${noteId}`)
    this.db.run(
      sql`INSERT INTO notes_fts (note_id, project_id, title, content) VALUES (${noteId}, ${projectId}, ${title}, ${content})`
    )
  }

  removeSearchIndex(noteId: string): void {
    this.db.run(sql`DELETE FROM notes_fts WHERE note_id = ${noteId}`)
  }

  search(projectId: string, query: string, limit: number): SearchHitRow[] {
    const terms = query
      .split(/\s+/)
      .filter((term) => term.length > 0)
      .map((term) => `"${term.replace(/"/g, '""')}"*`)
      .join(' ')
    if (terms.length === 0) return []
    const rows = this.db.all<{
      note_id: string
      title: string
      snippet: string
    }>(sql`
      SELECT note_id, title,
             snippet(notes_fts, 3, '[[', ']]', '…', 12) AS snippet
      FROM notes_fts
      WHERE project_id = ${projectId} AND notes_fts MATCH ${terms}
      ORDER BY bm25(notes_fts, 4.0, 1.0)
      LIMIT ${limit}
    `)
    const words = query
      .toLowerCase()
      .split(/\s+/)
      .filter((word) => word.length > 0)
    return rows.map((row) => ({
      noteId: row.note_id,
      title: row.title,
      snippet: row.snippet,
      matchedIn: words.some((word) => row.title.toLowerCase().includes(word)) ? 'title' : 'content'
    }))
  }

  // ---- Versions ----

  listVersions(noteId: string): NoteVersionRow[] {
    return this.db
      .select()
      .from(noteVersions)
      .where(eq(noteVersions.noteId, noteId))
      .orderBy(desc(noteVersions.createdAt))
      .all()
  }

  getVersion(id: string): NoteVersionRow | null {
    return this.db.select().from(noteVersions).where(eq(noteVersions.id, id)).get() ?? null
  }

  insertVersion(values: {
    id: string
    noteId: string
    filePath: string
    sizeBytes: number
    contentHash: string
    reason: NoteVersionRow['reason']
  }): NoteVersionRow {
    this.db.insert(noteVersions).values(values).run()
    return this.getVersion(values.id)!
  }

  deleteVersions(ids: string[]): void {
    if (ids.length === 0) return
    this.db.delete(noteVersions).where(inArray(noteVersions.id, ids)).run()
  }
}
