import type { IpcMainInvokeEvent } from 'electron'
import { ZodError } from 'zod'
import { ipcContracts, type IpcChannel, type IpcInput, type IpcOutput } from '@shared/ipc/contracts'
import type { IpcResult } from '@shared/types/ipc'
import { isTrustedSender, type TrustedOrigins } from '@main/security/sender'

export class IpcHandlerError extends Error {
  constructor(
    readonly code: 'NOT_FOUND' | 'FORBIDDEN' | 'VALIDATION_ERROR' | 'CONFLICT',
    message: string,
    readonly details?: unknown
  ) {
    super(message)
    this.name = 'IpcHandlerError'
  }
}

export type HandlerImplementation<C extends IpcChannel> = (
  input: IpcOutputOfInput<C>,
  event: IpcMainInvokeEvent
) => Promise<IpcOutput<C>> | IpcOutput<C>

type IpcOutputOfInput<C extends IpcChannel> = import('zod').z.output<
  (typeof ipcContracts)[C]['input']
>

export interface HandlerContext {
  origins: () => TrustedOrigins
  onError?: (channel: IpcChannel, error: unknown) => void
}

/**
 * Wraps a channel implementation with sender verification, Zod validation of the input and of the
 * output, and a uniform `IpcResult` envelope. Never leaks stack traces to the renderer.
 */
export function createIpcHandler<C extends IpcChannel>(
  channel: C,
  implementation: HandlerImplementation<C>,
  context: HandlerContext
): (event: IpcMainInvokeEvent, rawInput: unknown) => Promise<IpcResult<IpcOutput<C>>> {
  const contract = ipcContracts[channel]
  return async (event, rawInput) => {
    const trusted = isTrustedSender(
      {
        frameUrl: event.senderFrame?.url,
        isMainFrame: event.senderFrame ? event.senderFrame.parent === null : false,
        webContentsId: event.sender.id
      },
      context.origins()
    )
    if (!trusted) {
      context.onError?.(channel, new Error('Untrusted sender'))
      return {
        ok: false,
        error: {
          code: 'UNAUTHORIZED_SENDER',
          message: 'The request did not come from a trusted window'
        }
      }
    }

    const parsedInput = contract.input.safeParse(rawInput)
    if (!parsedInput.success) {
      return {
        ok: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: `Invalid payload for ${channel}`,
          details: parsedInput.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message
          }))
        }
      }
    }

    try {
      const result = await implementation(parsedInput.data as IpcInput<C> as never, event)
      const parsedOutput = contract.output.safeParse(result)
      if (!parsedOutput.success) {
        context.onError?.(channel, parsedOutput.error)
        return {
          ok: false,
          error: { code: 'INTERNAL_ERROR', message: `Invalid response produced for ${channel}` }
        }
      }
      return { ok: true, data: parsedOutput.data as IpcOutput<C> }
    } catch (error) {
      context.onError?.(channel, error)
      if (error instanceof IpcHandlerError) {
        return {
          ok: false,
          error: { code: error.code, message: error.message, details: error.details }
        }
      }
      if (error instanceof ZodError) {
        return { ok: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid data' } }
      }
      return {
        ok: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'The operation failed. Check the application log.'
        }
      }
    }
  }
}
