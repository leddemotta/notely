import { useEffect } from 'react'
import { create } from 'zustand'
import type { AppInfo } from '@shared/ipc/contracts'
import { notely } from '@/lib/notely-api'

interface AppInfoState {
  info: AppInfo | null
  error: string | null
  loading: boolean
  load: (force?: boolean) => Promise<void>
}

const useAppInfoStore = create<AppInfoState>((set, get) => ({
  info: null,
  error: null,
  loading: false,
  load: async (force = false) => {
    if (get().loading || (get().info && !force)) return
    set({ loading: true, error: null })
    try {
      const info = await notely.app.getInfo()
      set({ info, loading: false })
    } catch (error) {
      set({ error: error instanceof Error ? error.message : String(error), loading: false })
    }
  }
}))

/** Static application information (version, paths, database status) fetched once per session. */
export function useAppInfo(): Omit<AppInfoState, 'load'> & { reload: () => void } {
  const { info, error, loading, load } = useAppInfoStore()
  useEffect(() => {
    void load()
  }, [load])
  return { info, error, loading: loading || (!info && !error), reload: () => void load(true) }
}
