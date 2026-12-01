import { index, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { boolean, createdAt, id, sortOrder, updatedAt } from './columns'
import { projects } from './projects'

export const MEDIA_SOURCE_KINDS = ['folder', 'file'] as const
export type MediaSourceKind = (typeof MEDIA_SOURCE_KINDS)[number]

/**
 * A folder (or single file) anywhere on the local disk that holds media belonging to a project.
 * Notely only stores the absolute path; the files are never copied or moved.
 */
export const mediaSources = sqliteTable(
  'media_sources',
  {
    id: id(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    /** Absolute local path (drive letter on Windows; UNC and device paths are refused). */
    path: text('path').notNull(),
    label: text('label'),
    kind: text('kind', { enum: MEDIA_SOURCE_KINDS }).notNull().default('folder'),
    /** Folders only: scan sub-folders too. */
    recursive: boolean('recursive', true),
    sortOrder: sortOrder(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [
    index('media_sources_project_id_idx').on(table.projectId),
    uniqueIndex('media_sources_project_path_unique').on(table.projectId, table.path)
  ]
)

export type MediaSource = typeof mediaSources.$inferSelect
export type NewMediaSource = typeof mediaSources.$inferInsert
