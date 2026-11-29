import { and, asc, count, desc, eq, isNull, ne } from 'drizzle-orm'
import type { NotelyDatabase } from '@main/database/client'
import { folders, notes, projects, type Project as ProjectRow } from '@main/database/schemas'
import type { ProjectStatus } from '@shared/schemas/projects'

export interface ProjectRecord extends ProjectRow {
  noteCount: number
  folderCount: number
}

export interface ProjectInsert {
  id: string
  name: string
  description: string | null
  websiteUrl: string | null
  repositoryUrl: string | null
  color: string | null
  status: ProjectStatus
  isFavorite: boolean
  sortOrder: number
}

export type ProjectPatch = Partial<
  Pick<
    ProjectInsert,
    | 'name'
    | 'description'
    | 'websiteUrl'
    | 'repositoryUrl'
    | 'color'
    | 'status'
    | 'isFavorite'
    | 'sortOrder'
  > & { logoPath: string | null }
>

export class ProjectRepository {
  constructor(private readonly db: NotelyDatabase) {}

  list(includeArchived: boolean): ProjectRecord[] {
    const rows = this.db
      .select()
      .from(projects)
      .where(includeArchived ? undefined : ne(projects.status, 'archived'))
      .orderBy(desc(projects.isFavorite), asc(projects.sortOrder), asc(projects.name))
      .all()
    return rows.map((row) => this.withCounts(row))
  }

  get(id: string): ProjectRecord | null {
    const row = this.db.select().from(projects).where(eq(projects.id, id)).get()
    return row ? this.withCounts(row) : null
  }

  insert(values: ProjectInsert): ProjectRecord {
    this.db.insert(projects).values(values).run()
    return this.get(values.id)!
  }

  update(id: string, patch: ProjectPatch): ProjectRecord | null {
    const clean = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined)
    )
    if (Object.keys(clean).length > 0) {
      this.db
        .update(projects)
        .set({ ...clean, updatedAt: new Date() })
        .where(eq(projects.id, id))
        .run()
    }
    return this.get(id)
  }

  delete(id: string): void {
    this.db.delete(projects).where(eq(projects.id, id)).run()
  }

  nextSortOrder(): number {
    const row = this.db.select({ value: count() }).from(projects).get()
    return row?.value ?? 0
  }

  private withCounts(row: ProjectRow): ProjectRecord {
    const noteCount =
      this.db
        .select({ value: count() })
        .from(notes)
        .where(and(eq(notes.projectId, row.id), isNull(notes.deletedAt)))
        .get()?.value ?? 0
    const folderCount =
      this.db.select({ value: count() }).from(folders).where(eq(folders.projectId, row.id)).get()
        ?.value ?? 0
    return { ...row, noteCount, folderCount }
  }
}
