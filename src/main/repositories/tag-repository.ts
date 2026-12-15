import { and, asc, count, eq, inArray, notInArray, sql } from 'drizzle-orm'
import type { NotelyDatabase } from '@main/database/client'
import {
  bookmarks,
  entityTags,
  projects,
  tags,
  tasks,
  type TaggableEntity
} from '@main/database/schemas'

export type TagRow = typeof tags.$inferSelect

export class TagRepository {
  constructor(private readonly db: NotelyDatabase) {}

  list(): Array<TagRow & { usage: number }> {
    const usage = this.db
      .select({ tagId: entityTags.tagId, total: count().as('total') })
      .from(entityTags)
      .groupBy(entityTags.tagId)
      .as('usage')
    return this.db
      .select({
        id: tags.id,
        name: tags.name,
        color: tags.color,
        createdAt: tags.createdAt,
        usage: sql<number>`coalesce(${usage.total}, 0)`
      })
      .from(tags)
      .leftJoin(usage, eq(usage.tagId, tags.id))
      .orderBy(asc(sql`${tags.name} collate nocase`))
      .all()
  }

  get(id: string): TagRow | undefined {
    return this.db.select().from(tags).where(eq(tags.id, id)).get()
  }

  findByName(name: string): TagRow | undefined {
    return this.db
      .select()
      .from(tags)
      .where(sql`${tags.name} = ${name} collate nocase`)
      .get()
  }

  existing(ids: string[]): string[] {
    if (ids.length === 0) return []
    return this.db
      .select({ id: tags.id })
      .from(tags)
      .where(inArray(tags.id, ids))
      .all()
      .map((row) => row.id)
  }

  insert(row: { id: string; name: string; color: string | null }): TagRow {
    return this.db.insert(tags).values(row).returning().get()
  }

  update(id: string, patch: { name?: string; color?: string | null }): TagRow | undefined {
    return this.db.update(tags).set(patch).where(eq(tags.id, id)).returning().get()
  }

  delete(id: string): void {
    this.db.delete(tags).where(eq(tags.id, id)).run()
  }

  /** Replaces the tags of one entity, keeping the given order irrelevant (sorted by name on read). */
  setEntityTags(entityType: TaggableEntity, entityId: string, tagIds: string[]): void {
    this.db.transaction((tx) => {
      tx.delete(entityTags)
        .where(and(eq(entityTags.entityType, entityType), eq(entityTags.entityId, entityId)))
        .run()
      if (tagIds.length > 0) {
        tx.insert(entityTags)
          .values(tagIds.map((tagId) => ({ entityType, entityId, tagId })))
          .run()
      }
    })
  }

  /** Tag ids per entity, ordered by tag name. Entities without tags are absent from the map. */
  tagIdsFor(entityType: TaggableEntity, entityIds: string[]): Map<string, string[]> {
    const result = new Map<string, string[]>()
    if (entityIds.length === 0) return result
    // SQLite limits bound parameters; chunk big lists (a busy board has a few hundred cards).
    for (let start = 0; start < entityIds.length; start += 500) {
      const chunk = entityIds.slice(start, start + 500)
      const rows = this.db
        .select({ entityId: entityTags.entityId, tagId: entityTags.tagId })
        .from(entityTags)
        .innerJoin(tags, eq(tags.id, entityTags.tagId))
        .where(and(eq(entityTags.entityType, entityType), inArray(entityTags.entityId, chunk)))
        .orderBy(asc(sql`${tags.name} collate nocase`))
        .all()
      for (const row of rows) {
        const list = result.get(row.entityId)
        if (list) list.push(row.tagId)
        else result.set(row.entityId, [row.tagId])
      }
    }
    return result
  }

  removeEntities(entityType: TaggableEntity, entityIds: string[]): void {
    if (entityIds.length === 0) return
    this.db
      .delete(entityTags)
      .where(and(eq(entityTags.entityType, entityType), inArray(entityTags.entityId, entityIds)))
      .run()
  }

  /** Drops tag links whose task, project or bookmark no longer exists. Returns how many. */
  sweepOrphans(): number {
    const sweep = (
      entityType: TaggableEntity,
      table: typeof tasks | typeof projects | typeof bookmarks
    ) =>
      this.db
        .delete(entityTags)
        .where(
          and(
            eq(entityTags.entityType, entityType),
            notInArray(entityTags.entityId, this.db.select({ id: table.id }).from(table))
          )
        )
        .run().changes
    return sweep('task', tasks) + sweep('project', projects) + sweep('bookmark', bookmarks)
  }
}
