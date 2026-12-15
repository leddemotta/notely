import { z } from 'zod'
import { idSchema } from './projects'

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
  pipeName: z.string()
})
export type McpState = z.infer<typeof mcpStateSchema>

/** What `mcp:copy` puts on the clipboard (built in the main process, with the real token). */
export const mcpCopyKindSchema = z.enum([
  'token',
  'claude-code',
  'claude-desktop',
  'antigravity',
  'agy'
])
export type McpCopyKind = z.infer<typeof mcpCopyKindSchema>

/** Data an MCP client changed: the windows reload the matching lists. */
export const DATA_SCOPES = [
  'tasks',
  'projects',
  'notes',
  'bookmarks',
  'quick-notes',
  'tags'
] as const
export const dataChangedEventSchema = z.object({
  scope: z.enum(DATA_SCOPES),
  projectId: idSchema.nullable().default(null)
})
export type DataChangedEvent = z.infer<typeof dataChangedEventSchema>
export type DataScope = (typeof DATA_SCOPES)[number]
