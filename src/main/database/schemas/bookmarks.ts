import { index, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { boolean, createdAt, id, sortOrder, updatedAt } from './columns'
import { projects } from './projects'

export const CATEGORY_KINDS = ['bookmark'] as const

export const categories = sqliteTable(
  'categories',
  {
    id: id(),
    name: text('name').notNull(),
    kind: text('kind', { enum: CATEGORY_KINDS }).notNull().default('bookmark'),
    isDefault: boolean('is_default'),
    sortOrder: sortOrder(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [uniqueIndex('categories_kind_name_unique').on(table.kind, table.name)]
)

export const bookmarks = sqliteTable(
  'bookmarks',
  {
    id: id(),
    title: text('title').notNull(),
    url: text('url').notNull(),
    description: text('description'),
    /** Cached favicon path relative to `bookmarks/favicons/`. */
    faviconPath: text('favicon_path'),
    categoryId: text('category_id').references(() => categories.id, { onDelete: 'set null' }),
    projectId: text('project_id').references(() => projects.id, { onDelete: 'set null' }),
    isFavorite: boolean('is_favorite'),
    sortOrder: sortOrder(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [
    index('bookmarks_url_idx').on(table.url),
    index('bookmarks_category_id_idx').on(table.categoryId),
    index('bookmarks_project_id_idx').on(table.projectId)
  ]
)

export type Category = typeof categories.$inferSelect
export type Bookmark = typeof bookmarks.$inferSelect
