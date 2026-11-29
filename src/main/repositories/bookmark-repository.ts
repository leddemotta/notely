import { and, asc, count, desc, eq, sql } from 'drizzle-orm'
import type { NotelyDatabase } from '@main/database/client'
import {
  bookmarks,
  categories,
  type Bookmark as BookmarkRow,
  type Category as CategoryRow
} from '@main/database/schemas'

export interface BookmarkInsert {
  id: string
  title: string
  url: string
  description: string | null
  faviconPath: string | null
  categoryId: string | null
  projectId: string | null
  isFavorite: boolean
  sortOrder: number
}

export type BookmarkPatch = Partial<Omit<BookmarkInsert, 'id'>>

export interface CategoryRecord extends CategoryRow {
  bookmarkCount: number
}

export class BookmarkRepository {
  constructor(private readonly db: NotelyDatabase) {}

  list(filter: { categoryId?: string; projectId?: string; favoritesOnly: boolean }): BookmarkRow[] {
    const conditions = [
      filter.categoryId ? eq(bookmarks.categoryId, filter.categoryId) : undefined,
      filter.projectId ? eq(bookmarks.projectId, filter.projectId) : undefined,
      filter.favoritesOnly ? eq(bookmarks.isFavorite, true) : undefined
    ].filter((condition): condition is NonNullable<typeof condition> => condition !== undefined)
    return this.db
      .select()
      .from(bookmarks)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(bookmarks.isFavorite), asc(bookmarks.sortOrder), asc(bookmarks.title))
      .all()
  }

  get(id: string): BookmarkRow | null {
    return this.db.select().from(bookmarks).where(eq(bookmarks.id, id)).get() ?? null
  }

  findByUrl(normalizedUrl: string, exceptId?: string): BookmarkRow | null {
    const rows = this.db.select().from(bookmarks).where(eq(bookmarks.url, normalizedUrl)).all()
    return rows.find((row) => row.id !== exceptId) ?? null
  }

  insert(values: BookmarkInsert): BookmarkRow {
    this.db.insert(bookmarks).values(values).run()
    return this.get(values.id)!
  }

  update(id: string, patch: BookmarkPatch): BookmarkRow | null {
    const clean = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined)
    )
    if (Object.keys(clean).length > 0) {
      this.db
        .update(bookmarks)
        .set({ ...clean, updatedAt: new Date() })
        .where(eq(bookmarks.id, id))
        .run()
    }
    return this.get(id)
  }

  delete(id: string): void {
    this.db.delete(bookmarks).where(eq(bookmarks.id, id)).run()
  }

  nextSortOrder(): number {
    const row = this.db
      .select({ value: sql<number>`coalesce(max(${bookmarks.sortOrder}), -1) + 1` })
      .from(bookmarks)
      .get()
    return row?.value ?? 0
  }

  setOrders(orderedIds: string[]): void {
    this.db.transaction((tx) => {
      orderedIds.forEach((id, index) => {
        tx.update(bookmarks).set({ sortOrder: index }).where(eq(bookmarks.id, id)).run()
      })
    })
  }

  // ---- Categories ----

  listCategories(): CategoryRecord[] {
    const rows = this.db
      .select()
      .from(categories)
      .where(eq(categories.kind, 'bookmark'))
      .orderBy(asc(categories.sortOrder), asc(categories.name))
      .all()
    return rows.map((row) => ({
      ...row,
      bookmarkCount:
        this.db
          .select({ value: count() })
          .from(bookmarks)
          .where(eq(bookmarks.categoryId, row.id))
          .get()?.value ?? 0
    }))
  }

  getCategory(id: string): CategoryRow | null {
    return this.db.select().from(categories).where(eq(categories.id, id)).get() ?? null
  }

  findCategoryByName(name: string): CategoryRow | null {
    return (
      this.db
        .select()
        .from(categories)
        .where(
          and(eq(categories.kind, 'bookmark'), sql`lower(${categories.name}) = lower(${name})`)
        )
        .get() ?? null
    )
  }

  insertCategory(values: { id: string; name: string; sortOrder: number }): CategoryRow {
    this.db
      .insert(categories)
      .values({ ...values, kind: 'bookmark', isDefault: false })
      .run()
    return this.getCategory(values.id)!
  }

  updateCategory(id: string, patch: { name?: string; sortOrder?: number }): CategoryRow | null {
    const clean = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined)
    )
    if (Object.keys(clean).length > 0) {
      this.db
        .update(categories)
        .set({ ...clean, updatedAt: new Date() })
        .where(eq(categories.id, id))
        .run()
    }
    return this.getCategory(id)
  }

  deleteCategory(id: string): void {
    this.db.delete(categories).where(eq(categories.id, id)).run()
  }

  nextCategorySortOrder(): number {
    const row = this.db
      .select({ value: sql<number>`coalesce(max(${categories.sortOrder}), -1) + 1` })
      .from(categories)
      .get()
    return row?.value ?? 0
  }
}
