import { useCallback, useEffect, useState } from 'react'
import type { VaultEntrySummary } from '@shared/schemas/vault'
import { notely } from '@/lib/notely-api'
import { useVaultStore } from '@/stores/vault-store'

type Kind = VaultEntrySummary['kind']
type EntryOf<K extends Kind> = Extract<VaultEntrySummary, { kind: K }>

interface VaultEntriesState<K extends Kind> {
  entries: Array<EntryOf<K>>
  loading: boolean
  error: string | null
  reload: () => Promise<void>
}

/**
 * Summaries of one kind of vault entry (never the secrets). Kept in component state only, loaded
 * when the vault unlocks and dropped as soon as it locks.
 */
export function useVaultEntries<K extends Kind>(kind: K): VaultEntriesState<K> {
  const locked = useVaultStore((state) => state.locked)
  const [entries, setEntries] = useState<Array<EntryOf<K>>>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (useVaultStore.getState().locked) {
      setEntries([])
      return
    }
    setLoading(true)
    setError(null)
    try {
      const all = await notely.vault.list()
      setEntries(all.filter((entry): entry is EntryOf<K> => entry.kind === kind))
    } catch (failure) {
      setEntries([])
      setError(failure instanceof Error ? failure.message : String(failure))
    } finally {
      setLoading(false)
    }
  }, [kind])

  useEffect(() => {
    // Deferred so the state updates happen outside the effect body.
    void Promise.resolve().then(reload)
  }, [locked, reload])

  return { entries: locked ? [] : entries, loading, error, reload }
}
