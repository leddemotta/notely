import type { NotelyApi } from './index'

declare global {
  interface Window {
    /** Typed, whitelisted bridge to the main process. See src/shared/ipc/contracts.ts. */
    notely: NotelyApi
  }
}

export type { NotelyApi }
