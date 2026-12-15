import type { McpCopyKind, McpState } from '@shared/schemas/mcp'
import { IpcHandlerError } from '@main/ipc/create-handler'
import type { RegisterFn } from '@main/ipc/types'

export interface McpHandlerServices {
  mcp: {
    readonly state: McpState
    regenerate: () => Promise<McpState>
    clipboardText: (kind: McpCopyKind) => Promise<string>
  }
  /** Puts the text on the clipboard; the token itself never travels to the renderer. */
  writeClipboard: (text: string) => void
}

export function registerMcpHandlers(register: RegisterFn, services: McpHandlerServices): void {
  const guard = async <T>(fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn()
    } catch (error) {
      if (error instanceof Error && /data protection/i.test(error.message)) {
        throw new IpcHandlerError('FORBIDDEN', error.message)
      }
      throw error
    }
  }
  register('mcp:get-state', () => services.mcp.state)
  register('mcp:copy', (kind) =>
    guard(async () => services.writeClipboard(await services.mcp.clipboardText(kind)))
  )
  register('mcp:regenerate-token', () => guard(() => services.mcp.regenerate()))
}
