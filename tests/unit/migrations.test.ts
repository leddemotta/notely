import { describe, expect, it } from 'vitest'
import BetterSqlite3 from 'better-sqlite3'
import { openDatabase } from '@main/database/client'
import {
  countAppliedMigrations,
  loadBundledMigrations,
  runMigrations,
  splitStatements
} from '@main/database/migrator'

const EXPECTED_TABLES = [
  'projects',
  'folders',
  'notes',
  'note_versions',
  'tasks',
  'quick_notes',
  'bookmarks',
  'categories',
  'media_sources',
  'tags',
  'note_tags',
  'vault_entries',
  'settings',
  'activity_log'
]

function tableNames(db: BetterSqlite3.Database): string[] {
  return (
    db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as Array<{
      name: string
    }>
  ).map((row) => row.name)
}

describe('database migrations', () => {
  it('bundles at least the initial migration', () => {
    const migrations = loadBundledMigrations()
    expect(migrations.length).toBeGreaterThanOrEqual(1)
    expect(migrations[0].tag).toMatch(/^0000_/)
    expect(migrations[0].hash).toHaveLength(64)
  })

  it('splits SQL on drizzle statement breakpoints', () => {
    const statements = splitStatements(
      'CREATE TABLE a (id);\n--> statement-breakpoint\nCREATE INDEX i ON a (id);'
    )
    expect(statements).toHaveLength(2)
  })

  it('creates every table and is idempotent', () => {
    const db = new BetterSqlite3(':memory:')
    const first = runMigrations(db)
    expect(first.applied.length).toBe(first.total)
    for (const table of EXPECTED_TABLES) expect(tableNames(db)).toContain(table)

    const second = runMigrations(db)
    expect(second.applied).toEqual([])
    expect(countAppliedMigrations(db)).toBe(first.total)
    db.close()
  })

  it('refuses to continue when an applied migration changed', () => {
    const db = new BetterSqlite3(':memory:')
    const migrations = loadBundledMigrations()
    runMigrations(db, migrations)
    const tampered = migrations.map((migration, index) =>
      index === 0 ? { ...migration, hash: 'deadbeef' } : migration
    )
    expect(() => runMigrations(db, tampered)).toThrow(/different content/)
    db.close()
  })

  it('opens a database with foreign keys, seeds categories and reports info', () => {
    const handle = openDatabase({ path: ':memory:' })
    expect(handle.sqlite.pragma('foreign_keys', { simple: true })).toBe(1)
    const categories = handle.sqlite.prepare('SELECT COUNT(*) AS count FROM categories').get() as {
      count: number
    }
    expect(categories.count).toBe(16)
    const info = handle.info()
    expect(info.fts5).toBe(true)
    expect(info.appliedMigrations).toBeGreaterThanOrEqual(1)
    handle.close()
  })

  it('enforces foreign keys and cascades note deletion with projects', () => {
    const handle = openDatabase({ path: ':memory:' })
    const { sqlite } = handle
    const now = Date.now()
    sqlite
      .prepare('INSERT INTO projects (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run('p1', 'Demo', now, now)
    sqlite
      .prepare(
        'INSERT INTO notes (id, project_id, title, file_path, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run('n1', 'p1', 'Note', 'note.md', now, now)
    expect(() =>
      sqlite
        .prepare(
          'INSERT INTO notes (id, project_id, title, file_path, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run('n2', 'missing', 'Orphan', 'orphan.md', now, now)
    ).toThrow(/FOREIGN KEY/)
    sqlite.prepare('DELETE FROM projects WHERE id = ?').run('p1')
    const remaining = sqlite.prepare('SELECT COUNT(*) AS count FROM notes').get() as {
      count: number
    }
    expect(remaining.count).toBe(0)
    handle.close()
  })
})
