import { desc, eq, sql } from 'drizzle-orm'
import type { NotelyDatabase } from '@main/database/client'
import { quickNotes, type QuickNote as QuickNoteRow } from '@main/database/schemas'

export interface QuickNoteInsert {
  id: string
  content: string
  projectId: string | null
  sortOrder: number
}

export type QuickNotePatch = Partial<Omit<QuickNoteInsert, 'id'>>

export class QuickNoteRepository {
  constructor(private readonly db: NotelyDatabase) {}

  list(): QuickNoteRow[] {
    return this.db
      .select()
      .from(quickNotes)
      .orderBy(desc(quickNotes.sortOrder), desc(quickNotes.createdAt))
      .all()
  }

  get(id: string): QuickNoteRow | null {
    return this.db.select().from(quickNotes).where(eq(quickNotes.id, id)).get() ?? null
  }

  insert(values: QuickNoteInsert): QuickNoteRow {
    this.db.insert(quickNotes).values(values).run()
    return this.get(values.id)!
  }

  update(id: string, patch: QuickNotePatch): QuickNoteRow | null {
    const clean = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined)
    )
    if (Object.keys(clean).length > 0) {
      this.db
        .update(quickNotes)
        .set({ ...clean, updatedAt: new Date() })
        .where(eq(quickNotes.id, id))
        .run()
    }
    return this.get(id)
  }

  delete(id: string): void {
    this.db.delete(quickNotes).where(eq(quickNotes.id, id)).run()
  }

  nextSortOrder(): number {
    const row = this.db
      .select({ value: sql<number>`coalesce(max(${quickNotes.sortOrder}), -1) + 1` })
      .from(quickNotes)
      .get()
    return row?.value ?? 0
  }
}
