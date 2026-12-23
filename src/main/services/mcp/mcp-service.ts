import type {
  CodexConfigureResult,
  CodexStatus,
  McpCopyKind,
  McpState,
  McpTestResult,
  McpTestTarget,
  McpToolInfo
} from '@shared/schemas/mcp'
import {
  agyCommand,
  antigravityConfig,
  classifyMcpClient,
  claudeCodeCommand,
  claudeDesktopConfig,
  codexCommand,
  codexConfigToml,
  tunnelSetup
} from '@shared/utils/mcp-config'
import type { McpTokenStore } from './mcp-auth'
import { configuredToken, type CodexConfigurator } from './codex-config'
import type { ConnectionTestOptions } from './mcp-connection-test'
import { McpPipeServer } from './mcp-pipe-server'
import type { McpSession } from './mcp-protocol'

export interface McpServiceOptions {
  tokens: McpTokenStore
  pipePath: string
  bridgePath: string
  protectionAvailable: () => boolean
  createSession: () => McpSession
  /** Tool summaries for Settings (the same definitions the sessions serve). */
  tools: McpToolInfo[]
  /** Notely's entry in OpenAI Codex's config.toml (also read by the ChatGPT desktop app). */
  codex: CodexConfigurator
  /** Starts the bridge like a client would (see `testMcpConnection`). */
  testConnection: (options: ConnectionTestOptions) => Promise<McpTestResult>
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
      pipeName: this.options.pipePath,
      connectedClients: this.server.clientNames
        .filter((name): name is string => name !== null)
        .map((name) => ({ name, kind: classifyMcpClient(name) }))
        .filter((client) => client.kind !== 'test')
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
    const token = await this.currentToken()
    if (kind === 'token') return token
    if (kind === 'claude-code') return claudeCodeCommand(token, this.options.bridgePath)
    if (kind === 'agy') return agyCommand(token, this.options.bridgePath)
    if (kind === 'antigravity') return antigravityConfig(token, this.options.bridgePath)
    if (kind === 'codex') return codexCommand(token, this.options.bridgePath)
    if (kind === 'codex-toml') return codexConfigToml(token, this.options.bridgePath)
    return claudeDesktopConfig(token, this.options.bridgePath)
  }

  /** The ChatGPT (web) Secure MCP Tunnel commands, with the real token. */
  async tunnelText(tunnelId: string): Promise<string> {
    return tunnelSetup(await this.currentToken(), this.options.bridgePath, tunnelId)
  }

  get tools(): McpToolInfo[] {
    return this.options.tools
  }

  codexStatus(): Promise<CodexStatus> {
    return this.options.codex.status({ token: this.token, bridgePath: this.options.bridgePath })
  }

  /** Writes Notely's entry into Codex's config.toml (backup first). */
  async configureCodex(): Promise<CodexConfigureResult> {
    const token = await this.currentToken()
    const outcome = await this.options.codex.configure(token, this.options.bridgePath)
    this.options.log?.('Codex config.toml updated', {
      changed: outcome.changed,
      backup: outcome.backupPath !== null
    })
    return outcome
  }

  /**
   * `bridge`: the current setup. `codex`: the token Codex's config.toml holds, so a stale entry
   * fails the same way it would in Codex.
   */
  async testConnection(target: McpTestTarget): Promise<McpTestResult> {
    let token: string | null
    if (target === 'codex') {
      token = configuredToken(await this.options.codex.read().catch(() => null))
      if (!token) {
        return {
          ok: false,
          code: 'not-configured',
          nodeVersion: null,
          toolCount: 0,
          durationMs: 0
        }
      }
    } else {
      token = await this.currentToken()
    }
    const outcome = await this.options.testConnection({
      bridgePath: this.options.bridgePath,
      token
    })
    this.options.log?.('MCP connection test', { target, code: outcome.code })
    return outcome
  }

  private async currentToken(): Promise<string> {
    this.token ??= await this.options.tokens.ensure()
    return this.token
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
