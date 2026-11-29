import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core'
import { boolean, createdAt, id, sortOrder, updatedAt } from './columns'
import { projects } from './projects'

export const folders = sqliteTable(
  'folders',
  {
    id: id(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    parentId: text('parent_id').references((): AnySQLiteColumn => folders.id, {
      onDelete: 'cascade'
    }),
    name: text('name').notNull(),
    sortOrder: sortOrder(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [
    index('folders_project_id_idx').on(table.projectId),
    index('folders_parent_id_idx').on(table.parentId)
  ]
)

export const notes = sqliteTable(
  'notes',
  {
    id: id(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    folderId: text('folder_id').references(() => folders.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    /** Markdown file path relative to the project `notes/` directory. The file is the source of truth. */
    filePath: text('file_path').notNull(),
    /** Hash of the file content at the last known save, used to detect external changes. */
    contentHash: text('content_hash'),
    isFavorite: boolean('is_favorite'),
    isPinned: boolean('is_pinned'),
    sortOrder: sortOrder(),
    /** Soft delete timestamp: deleted notes can be restored while the file still exists. */
    deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [
    index('notes_project_id_idx').on(table.projectId),
    index('notes_folder_id_idx').on(table.folderId),
    uniqueIndex('notes_project_file_path_unique').on(table.projectId, table.filePath),
    index('notes_deleted_at_idx').on(table.deletedAt)
  ]
)

export const NOTE_VERSION_REASONS = ['autosave', 'manual', 'import', 'restore', 'external'] as const

export const noteVersions = sqliteTable(
  'note_versions',
  {
    id: id(),
    noteId: text('note_id')
      .notNull()
      .references(() => notes.id, { onDelete: 'cascade' }),
    /** Snapshot file path relative to the `history/` directory. */
    filePath: text('file_path').notNull(),
    sizeBytes: integer('size_bytes').notNull().default(0),
    contentHash: text('content_hash').notNull(),
    reason: text('reason', { enum: NOTE_VERSION_REASONS }).notNull().default('autosave'),
    createdAt: createdAt()
  },
  (table) => [index('note_versions_note_id_idx').on(table.noteId, table.createdAt)]
)

export const tags = sqliteTable(
  'tags',
  {
    id: id(),
    name: text('name').notNull(),
    color: text('color'),
    createdAt: createdAt()
  },
  (table) => [uniqueIndex('tags_name_unique').on(table.name)]
)

export const noteTags = sqliteTable(
  'note_tags',
  {
    noteId: text('note_id')
      .notNull()
      .references(() => notes.id, { onDelete: 'cascade' }),
    tagId: text('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' })
  },
  (table) => [
    primaryKey({ columns: [table.noteId, table.tagId] }),
    index('note_tags_tag_id_idx').on(table.tagId)
  ]
)

export type Folder = typeof folders.$inferSelect
export type Note = typeof notes.$inferSelect
export type NoteVersion = typeof noteVersions.$inferSelect
export type Tag = typeof tags.$inferSelect
