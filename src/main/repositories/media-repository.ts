import { and, asc, eq, sql } from 'drizzle-orm'
import type { NotelyDatabase } from '@main/database/client'
import { mediaSources, type MediaSource as MediaSourceRow } from '@main/database/schemas'

export interface MediaSourceInsert {
  id: string
  projectId: string
  path: string
  label: string | null
  kind: 'folder' | 'file'
  recursive: boolean
  sortOrder: number
}

export type MediaSourcePatch = Partial<
  Pick<MediaSourceInsert, 'label' | 'recursive' | 'sortOrder' | 'path'>
>

export class MediaRepository {
  constructor(private readonly db: NotelyDatabase) {}

  listByProject(projectId: string): MediaSourceRow[] {
    return this.db
      .select()
      .from(mediaSources)
      .where(eq(mediaSources.projectId, projectId))
      .orderBy(asc(mediaSources.sortOrder), asc(mediaSources.createdAt))
      .all()
  }

  get(id: string): MediaSourceRow | null {
    return this.db.select().from(mediaSources).where(eq(mediaSources.id, id)).get() ?? null
  }

  findByPath(projectId: string, path: string): MediaSourceRow | null {
    return (
      this.db
        .select()
        .from(mediaSources)
        .where(and(eq(mediaSources.projectId, projectId), eq(mediaSources.path, path)))
        .get() ?? null
    )
  }

  insert(values: MediaSourceInsert): MediaSourceRow {
    this.db.insert(mediaSources).values(values).run()
    return this.get(values.id)!
  }

  update(id: string, patch: MediaSourcePatch): MediaSourceRow | null {
    const clean = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined)
    )
    if (Object.keys(clean).length > 0) {
      this.db
        .update(mediaSources)
        .set({ ...clean, updatedAt: new Date() })
        .where(eq(mediaSources.id, id))
        .run()
    }
    return this.get(id)
  }

  delete(id: string): void {
    this.db.delete(mediaSources).where(eq(mediaSources.id, id)).run()
  }

  nextSortOrder(projectId: string): number {
    const row = this.db
      .select({ value: sql<number>`coalesce(max(${mediaSources.sortOrder}), -1) + 1` })
      .from(mediaSources)
      .where(eq(mediaSources.projectId, projectId))
      .get()
    return row?.value ?? 0
  }
}
