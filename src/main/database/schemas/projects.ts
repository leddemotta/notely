import { index, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { boolean, createdAt, id, sortOrder, updatedAt } from './columns'

export const PROJECT_STATUSES = ['active', 'paused', 'completed', 'archived'] as const
export type ProjectStatus = (typeof PROJECT_STATUSES)[number]

export const projects = sqliteTable(
  'projects',
  {
    id: id(),
    name: text('name').notNull(),
    description: text('description'),
    /** Path of the logo file relative to the project directory (e.g. `logo/logo.png`). */
    logoPath: text('logo_path'),
    websiteUrl: text('website_url'),
    repositoryUrl: text('repository_url'),
    color: text('color'),
    status: text('status', { enum: PROJECT_STATUSES }).notNull().default('active'),
    isFavorite: boolean('is_favorite'),
    sortOrder: sortOrder(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [
    index('projects_status_idx').on(table.status),
    index('projects_is_favorite_idx').on(table.isFavorite),
    index('projects_name_idx').on(table.name)
  ]
)

export type Project = typeof projects.$inferSelect
export type NewProject = typeof projects.$inferInsert
