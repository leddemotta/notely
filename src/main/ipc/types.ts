import type { IpcChannel } from '@shared/ipc/contracts'
import type { HandlerImplementation } from '@main/ipc/create-handler'

export type RegisterFn = <C extends IpcChannel>(
  channel: C,
  implementation: HandlerImplementation<C>
) => void
