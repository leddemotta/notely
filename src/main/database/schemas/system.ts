import { index, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { createdAt, id, updatedAt } from './columns'

/**
 * Internal key/value state of the application (seed flags, data migration markers...).
 * User-facing preferences live in `settings/settings.json`, not here (see docs/STORAGE.md).
 */
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  /** JSON-encoded value. */
  value: text('value').notNull(),
  updatedAt: updatedAt()
})

export const ACTIVITY_ENTITY_TYPES = [
  'project',
  'folder',
  'note',
  'task',
  'bookmark',
  'category',
  'tag',
  'vault_entry',
  'backup',
  'system'
] as const

export const activityLog = sqliteTable(
  'activity_log',
  {
    id: id(),
    entityType: text('entity_type', { enum: ACTIVITY_ENTITY_TYPES }).notNull(),
    entityId: text('entity_id'),
    action: text('action').notNull(),
    /** JSON-encoded, non-sensitive details. Never contains credential data. */
    details: text('details'),
    createdAt: createdAt()
  },
  (table) => [
    index('activity_log_created_at_idx').on(table.createdAt),
    index('activity_log_entity_idx').on(table.entityType, table.entityId)
  ]
)

export type ActivityLogEntry = typeof activityLog.$inferSelect
