import { z } from 'zod'
import { McpToolError, type McpTool, type McpToolDeps } from './mcp-tools'

/**
 * A minimal Model Context Protocol server (JSON-RPC 2.0): `initialize`, `ping`, `tools/list`
 * and `tools/call`. Notely only offers tools, so this small subset is the whole protocol surface
 * and keeps the dependency footprint at zero.
 */

export const SUPPORTED_PROTOCOL_VERSIONS = [
  '2025-11-25',
  '2025-06-18',
  '2025-03-26',
  '2024-11-05'
] as const
export const LATEST_PROTOCOL_VERSION = SUPPORTED_PROTOCOL_VERSIONS[0]

const ERROR = {
  parse: -32700,
  invalidRequest: -32600,
  methodNotFound: -32601,
  invalidParams: -32602,
  internal: -32603
} as const

const requestSchema = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.string(), z.number()]).nullable().optional(),
  method: z.string().min(1),
  params: z.unknown().optional()
})

const callParamsSchema = z.object({
  name: z.string(),
  arguments: z.record(z.string(), z.unknown()).optional()
})

type JsonRpcId = string | number | null

export type JsonRpcResponse =
  | { jsonrpc: '2.0'; id: JsonRpcId; result: unknown }
  | { jsonrpc: '2.0'; id: JsonRpcId; error: { code: number; message: string } }

export interface McpSessionOptions {
  tools: McpTool[]
  deps: McpToolDeps
  version: string
  /** Called with the tool name only (arguments and results are never logged). */
  onToolCall?: (name: string, ok: boolean) => void
}

const INSTRUCTIONS =
  "Notely is the user's local workspace: projects, Markdown notes, daily tasks (To do / Doing / Done board), quick notes and bookmarks. Use list_projects first to find ids. Dates are local days in YYYY-MM-DD. Passwords and API keys are not reachable."

export class McpSession {
  private readonly tools: Map<string, McpTool>
  private readonly toolList: unknown[]
  /** `clientInfo.name` from `initialize` (cleaned up), shown in Settings as the connected app. */
  clientName: string | null = null
  /** Called once the client said who it is. */
  onInitialized: (() => void) | null = null

  constructor(private readonly options: McpSessionOptions) {
    this.tools = new Map(options.tools.map((tool) => [tool.name, tool]))
    this.toolList = options.tools.map((tool) => ({
      name: tool.name,
      title: tool.title,
      description: tool.description,
      inputSchema: toInputSchema(tool),
      annotations: {
        title: tool.title,
        readOnlyHint: tool.readOnly,
        destructiveHint: tool.name.startsWith('delete_'),
        openWorldHint: false
      }
    }))
  }

  /** Handles one decoded message (or a batch); returns what to send back, or null for none. */
  async handle(message: unknown): Promise<JsonRpcResponse | JsonRpcResponse[] | null> {
    if (Array.isArray(message)) {
      if (message.length === 0) return failure(null, ERROR.invalidRequest, 'Empty batch')
      const replies = await Promise.all(message.map((item) => this.handleOne(item)))
      const sent = replies.filter((reply): reply is JsonRpcResponse => reply !== null)
      return sent.length > 0 ? sent : null
    }
    return this.handleOne(message)
  }

  private async handleOne(message: unknown): Promise<JsonRpcResponse | null> {
    const parsed = requestSchema.safeParse(message)
    if (!parsed.success) {
      // Responses from the client (we never send requests) and malformed input.
      if (isResponse(message)) return null
      return failure(null, ERROR.invalidRequest, 'Invalid JSON-RPC request')
    }
    const { id, method, params } = parsed.data
    const isNotification = id === undefined
    try {
      const result = await this.dispatch(method, params)
      return isNotification ? null : { jsonrpc: '2.0', id: id ?? null, result }
    } catch (error) {
      if (isNotification) return null
      if (error instanceof RpcError) return failure(id ?? null, error.code, error.message)
      return failure(id ?? null, ERROR.internal, 'Internal error')
    }
  }

  private async dispatch(method: string, params: unknown): Promise<unknown> {
    switch (method) {
      case 'initialize': {
        const requested = z.object({ protocolVersion: z.string() }).safeParse(params)
        const client = z.object({ clientInfo: z.object({ name: z.string() }) }).safeParse(params)
        if (client.success) {
          this.clientName = cleanClientName(client.data.clientInfo.name)
          this.onInitialized?.()
        }
        const version =
          requested.success &&
          (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(
            requested.data.protocolVersion
          )
            ? requested.data.protocolVersion
            : LATEST_PROTOCOL_VERSION
        return {
          protocolVersion: version,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'notely', title: 'Notely', version: this.options.version },
          instructions: INSTRUCTIONS
        }
      }
      case 'ping':
        return {}
      case 'tools/list':
        return { tools: this.toolList }
      case 'tools/call':
        return this.callTool(params)
      default:
        if (method.startsWith('notifications/')) return {}
        throw new RpcError(ERROR.methodNotFound, `Method not found: ${method}`)
    }
  }

  private async callTool(params: unknown): Promise<unknown> {
    const parsed = callParamsSchema.safeParse(params)
    if (!parsed.success) throw new RpcError(ERROR.invalidParams, 'Invalid tools/call parameters')
    const tool = this.tools.get(parsed.data.name)
    if (!tool) throw new RpcError(ERROR.invalidParams, `Unknown tool: ${parsed.data.name}`)
    try {
      const result = await tool.run(parsed.data.arguments ?? {}, this.options.deps)
      this.options.onToolCall?.(tool.name, true)
      return {
        content: [{ type: 'text', text: JSON.stringify(result ?? null, null, 2) }],
        ...(isPlainObject(result) ? { structuredContent: result } : {})
      }
    } catch (error) {
      this.options.onToolCall?.(tool.name, false)
      // Tool failures are results the agent can read and act on, not protocol errors.
      return {
        content: [{ type: 'text', text: toolErrorMessage(error) }],
        isError: true
      }
    }
  }
}

class RpcError extends Error {
  constructor(
    readonly code: number,
    message: string
  ) {
    super(message)
  }
}

function failure(id: JsonRpcId, code: number, message: string): JsonRpcResponse {
  return { jsonrpc: '2.0', id, error: { code, message } }
}

function isResponse(message: unknown): boolean {
  return (
    isPlainObject(message) &&
    message.jsonrpc === '2.0' &&
    'id' in message &&
    ('result' in message || 'error' in message)
  )
}

/** Printable characters only, at most 64: the name comes from the client and is displayed. */
export function cleanClientName(name: string): string | null {
  const cleaned = name
    .replace(/[^\p{L}\p{N} ._@/()-]/gu, '')
    .trim()
    .slice(0, 64)
  return cleaned.length > 0 ? cleaned : null
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Validation errors list the fields; service errors keep their (path-free) message. */
export function toolErrorMessage(error: unknown): string {
  if (error instanceof z.ZodError) {
    const issues = error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`)
    return `Invalid arguments: ${issues.join('; ')}`
  }
  if (error instanceof McpToolError) return error.message
  if (error instanceof Error && error.message) {
    return error.message.replace(/[A-Za-z]:\\[^\s'"]+/g, '<path>').slice(0, 300)
  }
  return 'The tool failed'
}

function toInputSchema(tool: McpTool): Record<string, unknown> {
  const schema = z.toJSONSchema(tool.input, { io: 'input', unrepresentable: 'any' }) as Record<
    string,
    unknown
  >
  delete schema.$schema
  return schema
}
