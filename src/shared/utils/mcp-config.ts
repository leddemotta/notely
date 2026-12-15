/**
 * Ready-to-paste configuration for MCP clients. The main process builds them with the real token
 * (for the clipboard); the renderer builds the same text with a masked token for display.
 */

export const MCP_SERVER_NAME = 'notely'
export const MCP_TOKEN_ENV = 'NOTELY_MCP_TOKEN'
/** Lets tests and power users point the bridge and the app at another pipe. */
export const MCP_PIPE_ENV = 'NOTELY_MCP_PIPE'
export const MASKED_TOKEN = '••••••••'

/** `\\.\pipe\notely-mcp-<user>`: one pipe per Windows account. */
export function mcpPipeName(username: string): string {
  const safe =
    username
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '_')
      .slice(0, 64) || 'user'
  return `\\\\.\\pipe\\notely-mcp-${safe}`
}

/** `claude mcp add …` for Claude Code (user scope, so every project sees it). */
export function claudeCodeCommand(token: string, bridgePath: string): string {
  return `claude mcp add --transport stdio --scope user --env ${MCP_TOKEN_ENV}=${token} ${MCP_SERVER_NAME} -- node "${bridgePath}"`
}

/** The `mcpServers` block for Claude Desktop's `claude_desktop_config.json`. */
export function claudeDesktopConfig(token: string, bridgePath: string): string {
  return JSON.stringify(
    {
      mcpServers: {
        [MCP_SERVER_NAME]: {
          command: 'node',
          args: [bridgePath],
          env: { [MCP_TOKEN_ENV]: token }
        }
      }
    },
    null,
    2
  )
}
