import { index, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { createdAt, id, updatedAt } from './columns'
import { projects } from './projects'

export const VAULT_ENTRY_KINDS = ['api_key', 'password'] as const
export type VaultEntryKind = (typeof VAULT_ENTRY_KINDS)[number]

/**
 * Non-sensitive pointer to an encrypted vault record.
 *
 * The record itself (name, secret, login identifier, URL, notes, category...) lives encrypted in
 * `vault/credentials.enc`. This table only exists so relationships (project association) and
 * ordering can be expressed in SQL without ever storing plaintext credential data or metadata.
 */
export const vaultEntries = sqliteTable(
  'vault_entries',
  {
    id: id(),
    kind: text('kind', { enum: VAULT_ENTRY_KINDS }).notNull(),
    projectId: text('project_id').references(() => projects.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [
    index('vault_entries_kind_idx').on(table.kind),
    index('vault_entries_project_id_idx').on(table.projectId)
  ]
)

export type VaultEntry = typeof vaultEntries.$inferSelect
