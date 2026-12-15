import { index, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { tags } from './notes'

/** Things tags can be put on outside notes. Vault entries keep their tags encrypted instead. */
export const TAGGABLE_ENTITIES = ['task', 'project', 'bookmark'] as const
export type TaggableEntity = (typeof TAGGABLE_ENTITIES)[number]

/**
 * Tags of tasks, projects and bookmarks (one shared tag list, the `tags` table). `entityId` has
 * no foreign key because it points to different tables: the services remove the rows when the
 * entity is deleted and a startup sweep drops any leftovers.
 */
export const entityTags = sqliteTable(
  'entity_tags',
  {
    entityType: text('entity_type', { enum: TAGGABLE_ENTITIES }).notNull(),
    entityId: text('entity_id').notNull(),
    tagId: text('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' })
  },
  (table) => [
    primaryKey({ columns: [table.entityType, table.entityId, table.tagId] }),
    index('entity_tags_tag_id_idx').on(table.tagId)
  ]
)

export type EntityTag = typeof entityTags.$inferSelect
