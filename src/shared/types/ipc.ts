export const IPC_ERROR_CODES = [
  'VALIDATION_ERROR',
  'UNAUTHORIZED_SENDER',
  'NOT_FOUND',
  'FORBIDDEN',
  'CONFLICT',
  'INTERNAL_ERROR'
] as const

export type IpcErrorCode = (typeof IPC_ERROR_CODES)[number]

export interface IpcError {
  code: IpcErrorCode
  message: string
  /** Optional machine-readable details (never contains secrets). */
  details?: unknown
}

export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: IpcError }

export class NotelyIpcError extends Error {
  readonly code: IpcErrorCode
  readonly details?: unknown

  constructor(error: IpcError) {
    super(error.message)
    this.name = 'NotelyIpcError'
    this.code = error.code
    this.details = error.details
  }
}
