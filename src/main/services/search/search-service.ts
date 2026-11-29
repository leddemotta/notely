import { sql } from 'drizzle-orm'
import type { NotelyDatabase } from '@main/database/client'
import {
  globalSearchInputSchema,
  type GlobalSearchInput,
  type GlobalSearchResult
} from '@shared/schemas/search'

/** Builds an FTS5 prefix query from free text ("foo bar" → "foo"* "bar"*). */
export function toFtsQuery(query: string): string {
  return query
    .split(/\s+/)
    .filter((term) => term.length > 0)
    .map((term) => `"${term.replace(/"/g, '""')}"*`)
    .join(' ')
}

/** Escapes LIKE wildcards; used with `ESCAPE '\'`. */
export function toLikePattern(query: string): string {
  return `%${query.replace(/[\\%_]/g, (match) => `\\${match}`)}%`
}

/**
 * Global search across notes (FTS5 full text), projects, tasks and bookmarks. The vault is
 * deliberately excluded: its records are encrypted and never indexed.
 */
export class SearchService {
  constructor(private readonly db: NotelyDatabase) {}

  search(input: GlobalSearchInput): GlobalSearchResult {
    const { query, limit } = globalSearchInputSchema.parse(input)
    const fts = toFtsQuery(query)
    const like = toLikePattern(query)

    const notes = fts
      ? this.db.all<{
          id: string
          project_id: string
          project_name: string
          title: string
          snippet: string
        }>(sql`
          SELECT f.note_id AS id, f.project_id, p.name AS project_name, n.title,
                 snippet(notes_fts, 3, '[[', ']]', '…', 10) AS snippet
          FROM notes_fts f
          JOIN notes n ON n.id = f.note_id AND n.deleted_at IS NULL
          JOIN projects p ON p.id = f.project_id
          WHERE notes_fts MATCH ${fts}
          ORDER BY bm25(notes_fts, 4.0, 1.0)
          LIMIT ${limit}
        `)
      : []

    const projects = this.db.all<{
      id: string
      name: string
      description: string | null
      status: string
    }>(sql`
      SELECT id, name, description, status FROM projects
      WHERE name LIKE ${like} ESCAPE '\\' OR description LIKE ${like} ESCAPE '\\'
      ORDER BY (status = 'archived'), (name LIKE ${like} ESCAPE '\\') DESC, name COLLATE NOCASE
      LIMIT ${limit}
    `)

    const tasks = this.db.all<{
      id: string
      title: string
      scheduled_date: string
      status: string
      project_id: string | null
    }>(sql`
      SELECT id, title, scheduled_date, status, project_id FROM tasks
      WHERE title LIKE ${like} ESCAPE '\\' OR description LIKE ${like} ESCAPE '\\'
      ORDER BY (status = 'completed'), scheduled_date DESC
      LIMIT ${limit}
    `)

    const bookmarks = this.db.all<{ id: string; title: string; url: string }>(sql`
      SELECT id, title, url FROM bookmarks
      WHERE title LIKE ${like} ESCAPE '\\' OR url LIKE ${like} ESCAPE '\\'
         OR description LIKE ${like} ESCAPE '\\'
      ORDER BY is_favorite DESC, title COLLATE NOCASE
      LIMIT ${limit}
    `)

    return {
      notes: notes.map((row) => ({
        id: row.id,
        projectId: row.project_id,
        projectName: row.project_name,
        title: row.title,
        snippet: row.snippet
      })),
      projects,
      tasks: tasks.map((row) => ({
        id: row.id,
        title: row.title,
        scheduledDate: row.scheduled_date,
        status: row.status,
        projectId: row.project_id
      })),
      bookmarks
    }
  }
}
