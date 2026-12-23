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

/**
 * `claude mcp add …` for Claude Code (user scope, so every project sees it). The server name must
 * come before the options: `--env` is variadic and would swallow a name that follows it.
 */
export function claudeCodeCommand(token: string, bridgePath: string): string {
  return `claude mcp add ${MCP_SERVER_NAME} --transport stdio --scope user --env ${MCP_TOKEN_ENV}=${token} -- node "${bridgePath}"`
}

/**
 * `agy mcp add …` for the Antigravity CLI: flags, then the name, then the command after `--`. It
 * writes the global `~/.gemini/config/mcp_config.json`, which the Antigravity IDE reads too.
 */
export function agyCommand(token: string, bridgePath: string): string {
  return `agy mcp add -e ${MCP_TOKEN_ENV}=${token} ${MCP_SERVER_NAME} -- node "${bridgePath}"`
}

/** The `mcpServers` block for Claude Desktop's `claude_desktop_config.json`. */
export function claudeDesktopConfig(token: string, bridgePath: string): string {
  return mcpServersJson(token, bridgePath)
}

/**
 * The `mcpServers` block for Antigravity (IDE and the `agy` CLI): its `mcp_config.json`, global
 * at `~/.gemini/config/` or per workspace at `.agents/`, uses the same local-server format.
 */
export function antigravityConfig(token: string, bridgePath: string): string {
  return mcpServersJson(token, bridgePath)
}

function mcpServersJson(token: string, bridgePath: string): string {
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

/**
 * `codex mcp add …` for the OpenAI Codex CLI: the name, `--env`, then the command after `--`. It
 * writes `~/.codex/config.toml`, which the Codex IDE extension and the ChatGPT desktop app's Codex
 * read too.
 */
export function codexCommand(token: string, bridgePath: string): string {
  return `codex mcp add ${MCP_SERVER_NAME} --env ${MCP_TOKEN_ENV}=${token} -- node "${bridgePath}"`
}

/** A TOML basic string: JSON escapes (\\, \", \n, \uXXXX) are valid TOML escapes too. */
export function tomlString(value: string): string {
  return JSON.stringify(value)
}

/** The `[mcp_servers.notely]` tables for Codex's `config.toml` (STDIO transport). */
export function codexConfigToml(token: string, bridgePath: string): string {
  return [
    `[mcp_servers.${MCP_SERVER_NAME}]`,
    `command = "node"`,
    `args = [${tomlString(bridgePath)}]`,
    '',
    `[mcp_servers.${MCP_SERVER_NAME}.env]`,
    `${MCP_TOKEN_ENV} = ${tomlString(token)}`
  ].join('\n')
}

/**
 * Ids `tunnel-client` accepts for a Secure MCP Tunnel: `tunnel_` + 32 lowercase letters or digits,
 * optionally with a 4-character namespace (`tunnel_<ns>_<32>`).
 */
export const TUNNEL_ID_PATTERN = /^tunnel_(?:[a-z0-9]{4}_)?[a-z0-9]{32}$/
export const TUNNEL_ID_PLACEHOLDER = 'tunnel_<your tunnel id>'
export const TUNNEL_PROFILE = 'notely'

/**
 * PowerShell lines that run OpenAI's `tunnel-client` with the Notely bridge as its local STDIO
 * MCP server, so ChatGPT on the web reaches Notely through an outbound-only tunnel. Notely never
 * runs this: the person does, with their own runtime key (Notely never asks for or stores it).
 * `--%` passes the rest of the line to tunnel-client verbatim, so the quoted bridge path survives
 * Windows PowerShell 5.1 as well as PowerShell 7. tunnel-client splits `--mcp-command` like a
 * POSIX shell, where `\` is an escape (`C:\Users` would become `C:Users`), so the path uses `/`,
 * which Windows and Node accept too.
 */
export function tunnelSetup(token: string, bridgePath: string, tunnelId: string): string {
  const command = `node \\"${bridgePath.replace(/\\/g, '/')}\\"`
  return [
    `$env:CONTROL_PLANE_API_KEY = "<runtime API key with Tunnels Read + Use>"`,
    `$env:${MCP_TOKEN_ENV} = "${token}"`,
    `tunnel-client --% init --sample sample_mcp_stdio_local --profile ${TUNNEL_PROFILE} --tunnel-id ${tunnelId} --mcp-command "${command}"`,
    `tunnel-client doctor --profile ${TUNNEL_PROFILE} --explain`,
    `tunnel-client run --profile ${TUNNEL_PROFILE}`
  ].join('\n')
}

/** Which app an MCP client is, from the name it sends in `initialize` (`clientInfo.name`). */
export type McpClientKind =
  'claude-code' | 'claude-desktop' | 'antigravity' | 'codex' | 'chatgpt' | 'test' | 'other'

/** The Settings tab each kind of client belongs to. */
export type McpIntegration = 'claude' | 'antigravity' | 'openai' | 'other'

export const MCP_TEST_CLIENT_NAME = 'notely-connection-test'

export function classifyMcpClient(name: string): McpClientKind {
  const value = name.toLowerCase()
  if (value === MCP_TEST_CLIENT_NAME) return 'test'
  if (value.includes('claude-code') || value.includes('claude code')) return 'claude-code'
  if (value.includes('claude')) return 'claude-desktop'
  if (/antigravity|\bagy\b|gemini/.test(value)) return 'antigravity'
  if (value.includes('codex')) return 'codex'
  if (/openai|chatgpt/.test(value)) return 'chatgpt'
  return 'other'
}

export function mcpIntegrationOf(kind: McpClientKind): McpIntegration {
  if (kind === 'claude-code' || kind === 'claude-desktop') return 'claude'
  if (kind === 'antigravity') return 'antigravity'
  if (kind === 'codex' || kind === 'chatgpt') return 'openai'
  return 'other'
}
