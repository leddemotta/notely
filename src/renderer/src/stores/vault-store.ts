import { create } from 'zustand'
import type { VaultAttemptResult, VaultStatus } from '@shared/schemas/vault'
import { notely } from '@/lib/notely-api'

interface VaultState {
  status: VaultStatus
  /** True once the first status has arrived from the main process. */
  ready: boolean
  /** Mirror of `status.locked` kept for convenience. */
  locked: boolean
  refresh: () => Promise<VaultStatus>
  apply: (status: VaultStatus) => void
  setup: (password: string) => Promise<void>
  unlock: (password: string) => Promise<VaultAttemptResult>
  unlockWithPin: (pin: string) => Promise<VaultAttemptResult>
  lock: () => Promise<void>
}

const INITIAL: VaultStatus = {
  initialized: false,
  locked: true,
  pinEnabled: false,
  pinAvailable: false,
  retryAfterMs: 0
}

/**
 * Lock-state mirror for the UI. Decrypted credentials are never kept here (nor anywhere global in
 * the renderer): pages ask the main process for summaries, and for individual secrets on demand.
 */
export const useVaultStore = create<VaultState>((set, get) => ({
  status: INITIAL,
  ready: false,
  locked: true,

  apply: (status) => set({ status, locked: status.locked, ready: true }),

  refresh: async () => {
    const status = await notely.vault.status()
    get().apply(status)
    return status
  },

  setup: async (password) => {
    get().apply(await notely.vault.setup({ password }))
  },

  unlock: async (password) => {
    const result = await notely.vault.unlock({ password })
    get().apply(result.status)
    return result
  },

  unlockWithPin: async (pin) => {
    const result = await notely.vault.unlockWithPin({ pin })
    get().apply(result.status)
    return result
  },

  lock: async () => {
    get().apply(await notely.vault.lock())
  }
}))

const ACTIVITY_THROTTLE_MS = 20_000

/**
 * Connects the store to the main process: initial status, lock/unlock events and user-activity
 * pings that keep the inactivity timer alive. Returns a cleanup function.
 */
export function connectVault(): () => void {
  const store = useVaultStore.getState()
  void store.refresh()
  const unsubscribe = notely.vault.onStateChanged((event) => {
    const { reason: _reason, ...status } = event
    void _reason
    useVaultStore.getState().apply(status)
  })
  let last = 0
  const onActivity = () => {
    if (useVaultStore.getState().locked) return
    const now = Date.now()
    if (now - last < ACTIVITY_THROTTLE_MS) return
    last = now
    void notely.vault.activity().catch(() => undefined)
  }
  const events: Array<keyof WindowEventMap> = ['keydown', 'pointerdown', 'wheel']
  for (const name of events) window.addEventListener(name, onActivity, { passive: true })
  return () => {
    unsubscribe()
    for (const name of events) window.removeEventListener(name, onActivity)
  }
}
