import { create } from 'zustand'
import type { VaultAttemptResult, VaultStatus } from '@shared/schemas/vault'
import { notely } from '@/lib/notely-api'

interface VaultState {
  status: VaultStatus
  /** True once the first status has arrived from the main process. */
  ready: boolean
  /** Mirror of `status.locked` kept for convenience. */
  locked: boolean
  /** The "save your recovery key" dialog (the key itself never enters the store). */
  recoveryDialogOpen: boolean
  openRecoveryDialog: () => void
  closeRecoveryDialog: () => void
  /**
   * The unlock dialog, opened on demand when a locked list is clicked (reveal, copy, edit…).
   * `unlockModuleName` is the already translated module shown in its description.
   */
  unlockDialogOpen: boolean
  unlockModuleName: string | null
  requestUnlock: (moduleName?: string) => void
  closeUnlockDialog: () => void
  refresh: () => Promise<VaultStatus>
  apply: (status: VaultStatus) => void
  setup: (password: string) => Promise<void>
  unlock: (password: string) => Promise<VaultAttemptResult>
  unlockWithPin: (pin: string) => Promise<VaultAttemptResult>
  /** Forgotten master password: recovery key + new password. */
  recover: (recoveryKey: string, newPassword: string) => Promise<VaultAttemptResult>
  /** Deletes the vault (an encrypted copy is kept); returns the copy's file name. */
  reset: () => Promise<string>
  lock: () => Promise<void>
}

const INITIAL: VaultStatus = {
  initialized: false,
  locked: true,
  pinEnabled: false,
  pinAvailable: false,
  retryAfterMs: 0,
  recoveryKeyEnabled: false
}

/**
 * Lock-state mirror for the UI. Decrypted credentials are never kept here (nor anywhere global in
 * the renderer): pages ask the main process for summaries, and for individual secrets on demand.
 */
export const useVaultStore = create<VaultState>((set, get) => ({
  status: INITIAL,
  ready: false,
  locked: true,
  recoveryDialogOpen: false,
  openRecoveryDialog: () => set({ recoveryDialogOpen: true }),
  closeRecoveryDialog: () => set({ recoveryDialogOpen: false }),
  unlockDialogOpen: false,
  unlockModuleName: null,
  requestUnlock: (moduleName) =>
    set({ unlockDialogOpen: true, unlockModuleName: moduleName ?? null }),
  closeUnlockDialog: () => set({ unlockDialogOpen: false }),

  // Unlocking (or erasing) the vault closes the unlock dialog wherever it was opened from.
  apply: (status) =>
    set((state) => ({
      status,
      locked: status.locked,
      ready: true,
      unlockDialogOpen: state.unlockDialogOpen && status.locked && status.initialized
    })),

  refresh: async () => {
    const status = await notely.vault.status()
    get().apply(status)
    return status
  },

  setup: async (password) => {
    get().apply(await notely.vault.setup({ password }))
    // A new vault gets its recovery key straight away.
    set({ recoveryDialogOpen: true })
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

  recover: async (recoveryKey, newPassword) => {
    const result = await notely.vault.recover({ recoveryKey, newPassword })
    get().apply(result.status)
    return result
  },

  reset: async () => {
    const result = await notely.vault.reset({ confirm: true })
    get().apply(result.status)
    return result.backupFile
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
