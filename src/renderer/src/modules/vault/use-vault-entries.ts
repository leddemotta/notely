import { useCallback, useEffect, useState } from 'react'
import { indexEntryToSummary, type VaultEntrySummary } from '@shared/schemas/vault'
import { notely } from '@/lib/notely-api'
import { useVaultStore } from '@/stores/vault-store'

type Kind = VaultEntrySummary['kind']
type EntryOf<K extends Kind> = Extract<VaultEntrySummary, { kind: K }>

interface VaultEntriesState<K extends Kind> {
  /**
   * Summaries while unlocked; while locked, the device-bound index mapped to the same shape with
   * the hidden fields blank (login identifier, notes, description), so rows can be listed.
   */
  entries: Array<EntryOf<K>>
  loading: boolean
  error: string | null
  /** Mirrors the store, so callers can mask the hidden fields of locked entries. */
  locked: boolean
  /**
   * Whether the locked list could be read: null until known, false when the vault was never
   * unlocked on this Windows account (or device protection is unavailable).
   */
  indexAvailable: boolean | null
  reload: () => Promise<void>
}

/**
 * Entries of one kind, never the secrets. Kept in component state only: summaries are loaded
 * when the vault unlocks and dropped as soon as it locks, when the index takes their place.
 */
export function useVaultEntries<K extends Kind>(kind: K): VaultEntriesState<K> {
  const locked = useVaultStore((state) => state.locked)
  const [entries, setEntries] = useState<Array<EntryOf<K>>>([])
  const [indexEntries, setIndexEntries] = useState<Array<EntryOf<K>>>([])
  const [indexAvailable, setIndexAvailable] = useState<boolean | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    const ofKind = (list: VaultEntrySummary[]) =>
      list.filter((entry): entry is EntryOf<K> => entry.kind === kind)
    setLoading(true)
    setError(null)
    try {
      if (useVaultStore.getState().locked) {
        setEntries([])
        const index = await notely.vault.listIndex()
        setIndexAvailable(index.available)
        setIndexEntries(ofKind(index.entries.map(indexEntryToSummary)))
      } else {
        const all = await notely.vault.list()
        setEntries(ofKind(all))
        setIndexAvailable(true)
      }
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

  return {
    entries: locked ? indexEntries : entries,
    loading,
    error,
    locked,
    indexAvailable,
    reload
  }
}
