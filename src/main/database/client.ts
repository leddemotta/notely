import BetterSqlite3 from 'better-sqlite3'
import type { Database as SqliteDatabase } from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import * as schema from './schemas'
import { countAppliedMigrations, runMigrations, type MigrationFile } from './migrator'

export type NotelyDatabase = BetterSQLite3Database<typeof schema>

export interface DatabaseHandle {
  sqlite: SqliteDatabase
  db: NotelyDatabase
  info: () => DatabaseInfo
  close: () => void
}

export interface DatabaseInfo {
  path: string
  sqliteVersion: string
  journalMode: string
  fts5: boolean
  appliedMigrations: number
}

export interface OpenDatabaseOptions {
  /** `:memory:` is accepted for tests. */
  path: string
  migrations?: MigrationFile[]
}

const DEFAULT_CATEGORIES = [
  'UI/UX',
  'Design',
  'Development',
  'Repositories',
  'Frameworks',
  'Components',
  'Artificial Intelligence',
  'Documentation',
  'Hosting',
  'Infrastructure',
  'Marketing',
  'Learning',
  'Inspiration',
  'Tools',
  'Videos',
  'Other'
]

function configurePragmas(sqlite: SqliteDatabase, inMemory: boolean): void {
  if (!inMemory) sqlite.pragma('journal_mode = WAL')
  sqlite.pragma('foreign_keys = ON')
  sqlite.pragma('busy_timeout = 5000')
  sqlite.pragma('synchronous = NORMAL')
  sqlite.pragma('temp_store = MEMORY')
}

function seedDefaults(db: NotelyDatabase): void {
  db.transaction((tx) => {
    DEFAULT_CATEGORIES.forEach((name, index) => {
      tx.insert(schema.categories)
        .values({ name, kind: 'bookmark', isDefault: true, sortOrder: index })
        .onConflictDoNothing()
        .run()
    })
  })
}

export function openDatabase(options: OpenDatabaseOptions): DatabaseHandle {
  const inMemory = options.path === ':memory:'
  const sqlite = new BetterSqlite3(options.path)
  try {
    configurePragmas(sqlite, inMemory)
    runMigrations(sqlite, options.migrations)
    const db = drizzle(sqlite, { schema })
    seedDefaults(db)

    const info = (): DatabaseInfo => ({
      path: options.path,
      sqliteVersion: (sqlite.prepare('SELECT sqlite_version() AS v').get() as { v: string }).v,
      journalMode: String(sqlite.pragma('journal_mode', { simple: true })),
      fts5: Boolean(
        (
          sqlite.prepare("SELECT sqlite_compileoption_used('ENABLE_FTS5') AS enabled").get() as {
            enabled: number
          }
        ).enabled
      ),
      appliedMigrations: countAppliedMigrations(sqlite)
    })

    return {
      sqlite,
      db,
      info,
      close: () => {
        if (sqlite.open) sqlite.close()
      }
    }
  } catch (error) {
    sqlite.close()
    throw error
  }
}
