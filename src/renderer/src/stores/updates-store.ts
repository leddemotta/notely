import { create } from 'zustand'
import type { UpdateState } from '@shared/schemas/updates'
import { notely } from '@/lib/notely-api'

interface UpdatesStore {
  state: UpdateState
  apply: (state: UpdateState) => void
  refresh: () => Promise<void>
  check: () => Promise<UpdateState>
  download: () => Promise<void>
  install: () => Promise<void>
}

const INITIAL: UpdateState = {
  status: 'unsupported',
  currentVersion: '',
  availableVersion: null,
  releaseNotes: null,
  releaseDate: null,
  progress: null,
  error: null,
  lastCheckedAt: null
}

/** Mirror of the main-process update state (no secrets involved). */
export const useUpdatesStore = create<UpdatesStore>((set, get) => ({
  state: INITIAL,
  apply: (state) => set({ state }),
  refresh: async () => get().apply(await notely.updates.getState()),
  check: async () => {
    const state = await notely.updates.check()
    get().apply(state)
    return state
  },
  download: async () => get().apply(await notely.updates.download()),
  install: () => notely.updates.install()
}))

/** Subscribes the store to main-process update events. Returns a cleanup function. */
export function connectUpdates(
  onChange: (next: UpdateState, previous: UpdateState) => void
): () => void {
  // The startup check may finish before this window subscribes: replay a pending update once.
  void useUpdatesStore
    .getState()
    .refresh()
    .then(() => {
      const current = useUpdatesStore.getState().state
      if (current.status === 'available' || current.status === 'downloaded') {
        onChange(current, INITIAL)
      }
    })
    .catch(() => undefined)
  return notely.updates.onStateChanged((next) => {
    const previous = useUpdatesStore.getState().state
    useUpdatesStore.getState().apply(next)
    onChange(next, previous)
  })
}
