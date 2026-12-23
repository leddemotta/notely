import type {
  CodexConfigureResult,
  CodexStatus,
  McpCopyKind,
  McpState,
  McpTestResult,
  McpTestTarget,
  McpToolInfo
} from '@shared/schemas/mcp'
import { IpcHandlerError } from '@main/ipc/create-handler'
import type { RegisterFn } from '@main/ipc/types'

export interface McpHandlerServices {
  mcp: {
    readonly state: McpState
    regenerate: () => Promise<McpState>
    clipboardText: (kind: McpCopyKind) => Promise<string>
    tunnelText: (tunnelId: string) => Promise<string>
    readonly tools: McpToolInfo[]
    testConnection: (target: McpTestTarget) => Promise<McpTestResult>
    codexStatus: () => Promise<CodexStatus>
    configureCodex: () => Promise<CodexConfigureResult>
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
      if (error instanceof Error && error.name === 'CodexConfigError') {
        throw new IpcHandlerError('VALIDATION_ERROR', error.message)
      }
      throw error
    }
  }
  register('mcp:get-state', () => services.mcp.state)
  register('mcp:copy', (kind) =>
    guard(async () => services.writeClipboard(await services.mcp.clipboardText(kind)))
  )
  register('mcp:regenerate-token', () => guard(() => services.mcp.regenerate()))
  register('mcp:copy-tunnel', ({ tunnelId }) =>
    guard(async () => services.writeClipboard(await services.mcp.tunnelText(tunnelId)))
  )
  register('mcp:list-tools', () => services.mcp.tools)
  register('mcp:test-connection', (target) => guard(() => services.mcp.testConnection(target)))
  register('mcp:codex-status', () => services.mcp.codexStatus())
  register('mcp:codex-configure', () => guard(() => services.mcp.configureCodex()))
}
