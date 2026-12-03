import { index, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { createdAt, id, sortOrder, updatedAt } from './columns'
import { projects } from './projects'

export const quickNotes = sqliteTable(
  'quick_notes',
  {
    id: id(),
    content: text('content').notNull().default(''),
    projectId: text('project_id').references(() => projects.id, { onDelete: 'set null' }),
    sortOrder: sortOrder(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [index('quick_notes_project_id_idx').on(table.projectId)]
)

export type QuickNote = typeof quickNotes.$inferSelect
export type NewQuickNote = typeof quickNotes.$inferInsert
