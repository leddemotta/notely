import { asc, eq } from 'drizzle-orm'
import type { NotelyDatabase } from '@main/database/client'
import { projects, vaultEntries, type VaultEntry } from '@main/database/schemas'
import type { VaultEntryKind } from '@main/database/schemas/vault'

/** Non-sensitive pointers to vault records (kind + project relationship). */
export class VaultRepository {
  constructor(private readonly db: NotelyDatabase) {}

  list(): VaultEntry[] {
    return this.db.select().from(vaultEntries).orderBy(asc(vaultEntries.createdAt)).all()
  }

  get(id: string): VaultEntry | null {
    return this.db.select().from(vaultEntries).where(eq(vaultEntries.id, id)).get() ?? null
  }

  insert(values: { id: string; kind: VaultEntryKind; projectId: string | null }): VaultEntry {
    this.db.insert(vaultEntries).values(values).run()
    return this.get(values.id)!
  }

  update(id: string, projectId: string | null): VaultEntry | null {
    this.db
      .update(vaultEntries)
      .set({ projectId, updatedAt: new Date() })
      .where(eq(vaultEntries.id, id))
      .run()
    return this.get(id)
  }

  delete(id: string): void {
    this.db.delete(vaultEntries).where(eq(vaultEntries.id, id)).run()
  }

  /** Replaces every pointer (used when restoring a vault backup). */
  replaceAll(entries: Array<{ id: string; kind: VaultEntryKind; projectId: string | null }>): void {
    this.db.transaction((tx) => {
      tx.delete(vaultEntries).run()
      for (const entry of entries) tx.insert(vaultEntries).values(entry).run()
    })
  }

  projectExists(id: string): boolean {
    return (
      this.db.select({ id: projects.id }).from(projects).where(eq(projects.id, id)).get() !==
      undefined
    )
  }
}
