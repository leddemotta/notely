import type { McpCopyKind, McpState } from '@shared/schemas/mcp'
import {
  agyCommand,
  antigravityConfig,
  claudeCodeCommand,
  claudeDesktopConfig
} from '@shared/utils/mcp-config'
import type { McpTokenStore } from './mcp-auth'
import { McpPipeServer } from './mcp-pipe-server'
import type { McpSession } from './mcp-protocol'

export interface McpServiceOptions {
  tokens: McpTokenStore
  pipePath: string
  bridgePath: string
  protectionAvailable: () => boolean
  createSession: () => McpSession
  log?: (message: string, details?: Record<string, unknown>) => void
}

type Listener = (state: McpState) => void

/**
 * Turns the MCP pipe on and off with the "AI agents" setting and builds the client
 * configuration. The token stays in the main process: the renderer only ever asks for it to be
 * copied to the clipboard.
 */
export class McpService {
  private readonly server: McpPipeServer
  private readonly listeners = new Set<Listener>()
  private token: string | null = null
  private enabled = false
  private error: string | null = null
  private applying: Promise<void> = Promise.resolve()

  constructor(private readonly options: McpServiceOptions) {
    this.server = new McpPipeServer({
      pipePath: options.pipePath,
      token: () => this.token,
      createSession: options.createSession,
      onClientsChanged: () => this.emit(),
      log: options.log
    })
  }

  get state(): McpState {
    return {
      enabled: this.enabled,
      status: this.server.listening ? 'listening' : this.error ? 'error' : 'off',
      clients: this.server.clientCount,
      error: this.error,
      hasToken: this.token !== null,
      protectionAvailable: this.options.protectionAvailable(),
      bridgePath: this.options.bridgePath,
      pipeName: this.options.pipePath
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Starts or stops the pipe to match the setting (calls are serialized). */
  apply(enabled: boolean): Promise<void> {
    this.applying = this.applying.then(() => this.applyNow(enabled))
    return this.applying
  }

  private async applyNow(enabled: boolean): Promise<void> {
    this.enabled = enabled
    if (!enabled) {
      this.error = null
      this.token ??= await this.options.tokens.read()
      await this.server.stop()
      this.emit()
      return
    }
    try {
      this.token = await this.options.tokens.ensure()
      await this.server.start()
      this.error = null
    } catch (error) {
      this.error = describeStartError(error)
      this.options.log?.('MCP could not start', { error: this.error })
    }
    this.emit()
  }

  /** New token: clients configured with the old one are disconnected and refused. */
  async regenerate(): Promise<McpState> {
    this.token = await this.options.tokens.regenerate()
    this.server.disconnectAll()
    this.emit()
    return this.state
  }

  /** The text `mcp:copy` puts on the clipboard (with the real token). */
  async clipboardText(kind: McpCopyKind): Promise<string> {
    const token = this.token ?? (await this.options.tokens.ensure())
    this.token = token
    if (kind === 'token') return token
    if (kind === 'claude-code') return claudeCodeCommand(token, this.options.bridgePath)
    if (kind === 'agy') return agyCommand(token, this.options.bridgePath)
    if (kind === 'antigravity') return antigravityConfig(token, this.options.bridgePath)
    return claudeDesktopConfig(token, this.options.bridgePath)
  }

  async dispose(): Promise<void> {
    await this.server.stop()
    this.listeners.clear()
  }

  private emit(): void {
    const state = this.state
    for (const listener of this.listeners) listener(state)
  }
}

function describeStartError(error: unknown): string {
  const code = (error as NodeJS.ErrnoException | null)?.code
  if (code === 'EADDRINUSE') return 'Another Notely instance is already serving AI agents'
  if (error instanceof Error && /data protection/i.test(error.message)) return error.message
  return 'The AI agents endpoint could not start'
}
