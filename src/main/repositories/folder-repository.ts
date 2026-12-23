import { and, asc, eq, isNull } from 'drizzle-orm'
import type { NotelyDatabase } from '@main/database/client'
import { folders, type Folder as FolderRow } from '@main/database/schemas'

export class FolderRepository {
  constructor(private readonly db: NotelyDatabase) {}

  listByProject(projectId: string): FolderRow[] {
    return this.db
      .select()
      .from(folders)
      .where(eq(folders.projectId, projectId))
      .orderBy(asc(folders.sortOrder), asc(folders.name))
      .all()
  }

  get(id: string): FolderRow | null {
    return this.db.select().from(folders).where(eq(folders.id, id)).get() ?? null
  }

  siblings(projectId: string, parentId: string | null): FolderRow[] {
    return this.db
      .select()
      .from(folders)
      .where(
        and(
          eq(folders.projectId, projectId),
          parentId === null ? isNull(folders.parentId) : eq(folders.parentId, parentId)
        )
      )
      .all()
  }

  insert(values: {
    id: string
    projectId: string
    parentId: string | null
    name: string
    sortOrder: number
  }): FolderRow {
    this.db.insert(folders).values(values).run()
    return this.get(values.id)!
  }

  rename(id: string, name: string): FolderRow | null {
    this.db.update(folders).set({ name, updatedAt: new Date() }).where(eq(folders.id, id)).run()
    return this.get(id)
  }

  setParent(id: string, parentId: string | null, sortOrder: number): FolderRow | null {
    this.db
      .update(folders)
      .set({ parentId, sortOrder, updatedAt: new Date() })
      .where(eq(folders.id, id))
      .run()
    return this.get(id)
  }

  delete(id: string): void {
    this.db.delete(folders).where(eq(folders.id, id)).run()
  }

  /** Returns the folder and all of its descendants (depth-first). */
  subtree(id: string): FolderRow[] {
    const root = this.get(id)
    if (!root) return []
    const all = this.listByProject(root.projectId)
    const result: FolderRow[] = []
    const visit = (folderId: string) => {
      const folder = all.find((item) => item.id === folderId)
      if (!folder) return
      result.push(folder)
      for (const child of all.filter((item) => item.parentId === folderId)) visit(child.id)
    }
    visit(id)
    return result
  }
}
