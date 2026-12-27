import { z } from 'zod'
import { idSchema } from './projects'
import { TUNNEL_ID_PATTERN } from '../utils/mcp-config'

/** State of the local MCP endpoint (AI agents), shown in Settings. Never carries the token. */
export const mcpStateSchema = z.object({
  enabled: z.boolean(),
  /** `listening` while the named pipe accepts clients; `error` when it could not start. */
  status: z.enum(['off', 'listening', 'error']),
  /** Authenticated clients currently connected. */
  clients: z.number().int().nonnegative(),
  error: z.string().nullable(),
  /** Whether an access token exists (it is created when the feature is first enabled). */
  hasToken: z.boolean(),
  /** Windows data protection is needed to keep the token at rest. */
  protectionAvailable: z.boolean(),
  /** Absolute path of the bundled stdio bridge script that MCP clients launch with Node. */
  bridgePath: z.string(),
  pipeName: z.string(),
  /** Apps connected right now, by the name they sent in `initialize` (connection tests left out). */
  connectedClients: z
    .array(
      z.object({
        name: z.string(),
        kind: z.enum([
          'claude-code',
          'claude-desktop',
          'antigravity',
          'codex',
          'chatgpt',
          'test',
          'other'
        ])
      })
    )
    .default([])
})
export type McpState = z.infer<typeof mcpStateSchema>

/** What `mcp:copy` puts on the clipboard (built in the main process, with the real token). */
export const mcpCopyKindSchema = z.enum([
  'token',
  'claude-code',
  'claude-desktop',
  'antigravity',
  'agy',
  'codex',
  'codex-toml'
])
export type McpCopyKind = z.infer<typeof mcpCopyKindSchema>

/** Tunnel id for the ChatGPT (web) Secure MCP Tunnel setup that `mcp:copy-tunnel` copies. */
export const mcpTunnelCopyInputSchema = z.object({
  tunnelId: z.string().regex(TUNNEL_ID_PATTERN)
})

/**
 * Notely's entry in the Codex `config.toml` (shared by the Codex CLI, the IDE extension and the
 * ChatGPT desktop app). `outdated`: present with another token or bridge path; `unsupported`:
 * written in a form Notely does not edit (inline table or dotted keys); `unreadable`: the file is
 * not valid TOML, so Notely leaves it alone.
 */
export const codexConfigStateSchema = z.enum([
  'no-file',
  'missing',
  'configured',
  'outdated',
  'unsupported',
  'unreadable'
])
export type CodexConfigState = z.infer<typeof codexConfigStateSchema>

export const codexStatusSchema = z.object({
  state: codexConfigStateSchema,
  configPath: z.string()
})
export type CodexStatus = z.infer<typeof codexStatusSchema>

export const codexConfigureResultSchema = z.object({
  status: codexStatusSchema,
  /** Copy of the previous file, or null when there was none to keep. */
  backupPath: z.string().nullable(),
  changed: z.boolean()
})
export type CodexConfigureResult = z.infer<typeof codexConfigureResultSchema>

/** `bridge`: the current token and bridge; `codex`: the token written in Codex's config.toml. */
export const mcpTestTargetSchema = z.enum(['bridge', 'codex'])
export type McpTestTarget = z.infer<typeof mcpTestTargetSchema>

export const mcpTestResultSchema = z.object({
  ok: z.boolean(),
  code: z.enum([
    'ok',
    'node-missing',
    'node-too-old',
    'not-running',
    /** Notely answered, but every agent connection slot is taken. */
    'busy',
    'token-refused',
    'not-configured',
    'timeout',
    'failed'
  ]),
  nodeVersion: z.string().nullable(),
  toolCount: z.number().int().nonnegative(),
  durationMs: z.number().int().nonnegative()
})
export type McpTestResult = z.infer<typeof mcpTestResultSchema>

/** What an agent can call, for the list in Settings (the same definitions the server serves). */
export const mcpToolInfoSchema = z.object({
  name: z.string(),
  title: z.string(),
  description: z.string(),
  readOnly: z.boolean()
})
export type McpToolInfo = z.infer<typeof mcpToolInfoSchema>

/** Data an MCP client changed: the windows reload the matching lists. */
export const DATA_SCOPES = [
  'tasks',
  'projects',
  'notes',
  'bookmarks',
  'quick-notes',
  'tags',
  'media'
] as const
export const dataChangedEventSchema = z.object({
  scope: z.enum(DATA_SCOPES),
  projectId: idSchema.nullable().default(null)
})
export type DataChangedEvent = z.infer<typeof dataChangedEventSchema>
export type DataScope = (typeof DATA_SCOPES)[number]
