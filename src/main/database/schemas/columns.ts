import { integer, text } from 'drizzle-orm/sqlite-core'
import { randomUUID } from 'node:crypto'

/** Stable, URL-safe identifier. Used for every entity and for project directory names. */
export const id = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => randomUUID())

export const createdAt = () =>
  integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .$defaultFn(() => new Date())

export const updatedAt = () =>
  integer('updated_at', { mode: 'timestamp_ms' })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdateFn(() => new Date())

export const boolean = (name: string, defaultValue = false) =>
  integer(name, { mode: 'boolean' }).notNull().default(defaultValue)

export const sortOrder = () => integer('sort_order').notNull().default(0)
