import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { randomBytes } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parse } from 'smol-toml'
import { z } from 'zod'
import {
  backupPathFor,
  CodexConfigError,
  CodexConfigurator,
  codexConfigPath,
  configuredToken,
  inspectCodexConfig,
  upsertCodexConfig
} from '@main/services/mcp/codex-config'
import { testMcpConnection } from '@main/services/mcp/mcp-connection-test'
import { McpPipeServer } from '@main/services/mcp/mcp-pipe-server'
import { cleanClientName, McpSession } from '@main/services/mcp/mcp-protocol'
import type { McpTool, McpToolDeps } from '@main/services/mcp/mcp-tools'
import {
  classifyMcpClient,
  codexCommand,
  codexConfigToml,
  mcpIntegrationOf,
  TUNNEL_ID_PATTERN,
  tunnelSetup
} from '@shared/utils/mcp-config'

const BRIDGE = resolve(__dirname, '../../resources/mcp/notely-mcp.cjs')
const BRIDGE_PATH = String.raw`C:\Program Files\Notely\resources\mcp\notely-mcp.cjs`

describe('Codex / ChatGPT setups', () => {
  it('builds the codex mcp add command and the config.toml tables', () => {
    expect(codexCommand('TOKEN', BRIDGE_PATH)).toBe(
      String.raw`codex mcp add notely --env NOTELY_MCP_TOKEN=TOKEN -- node "C:\Program Files\Notely\resources\mcp\notely-mcp.cjs"`
    )
    const toml = codexConfigToml('TOKEN', BRIDGE_PATH)
    expect(toml.split('\n')[0]).toBe('[mcp_servers.notely]')
    expect(parse(toml)).toEqual({
      mcp_servers: {
        notely: { command: 'node', args: [BRIDGE_PATH], env: { NOTELY_MCP_TOKEN: 'TOKEN' } }
      }
    })
  })

  it('builds the Secure MCP Tunnel commands without asking for an OpenAI key', () => {
    const text = tunnelSetup('TOKEN', BRIDGE_PATH, 'tunnel_0123456789abcdef0123456789abcdef')
    const lines = text.split('\n')
    // The runtime key stays a placeholder the person fills in; Notely never has it.
    expect(lines[0]).toMatch(/^\$env:CONTROL_PLANE_API_KEY = "<.+>"$/)
    expect(lines[1]).toBe('$env:NOTELY_MCP_TOKEN = "TOKEN"')
    // tunnel-client treats `\` as an escape inside --mcp-command, so the path uses `/`.
    expect(lines[2]).toBe(
      String.raw`tunnel-client --% init --sample sample_mcp_stdio_local --profile notely --tunnel-id tunnel_0123456789abcdef0123456789abcdef --mcp-command "node \"C:/Program Files/Notely/resources/mcp/notely-mcp.cjs\""`
    )
    expect(lines.slice(3)).toEqual([
      'tunnel-client doctor --profile notely --explain',
      'tunnel-client run --profile notely'
    ])
  })

  it('accepts only the tunnel ids tunnel-client accepts', () => {
    expect(TUNNEL_ID_PATTERN.test('tunnel_6b2c46a9af9081919c3df22b7eae777c')).toBe(true)
    expect(TUNNEL_ID_PATTERN.test('tunnel_ab12_6b2c46a9af9081919c3df22b7eae777c')).toBe(true)
    expect(TUNNEL_ID_PATTERN.test('tunnel_0123456789abcdef')).toBe(false)
    expect(TUNNEL_ID_PATTERN.test('tunnel_6B2C46A9AF9081919C3DF22B7EAE777C')).toBe(false)
  })

  it('tells the apps apart by the name they send in initialize', () => {
    expect(classifyMcpClient('claude-code')).toBe('claude-code')
    expect(classifyMcpClient('claude-ai')).toBe('claude-desktop')
    expect(classifyMcpClient('codex-mcp-client')).toBe('codex')
    expect(classifyMcpClient('Antigravity')).toBe('antigravity')
    expect(classifyMcpClient('openai-mcp')).toBe('chatgpt')
    expect(classifyMcpClient('notely-connection-test')).toBe('test')
    expect(classifyMcpClient('cursor')).toBe('other')
    expect(mcpIntegrationOf('codex')).toBe('openai')
    expect(mcpIntegrationOf('chatgpt')).toBe('openai')
    expect(mcpIntegrationOf('claude-desktop')).toBe('claude')
    expect(cleanClientName('  codex\u0000-mcp\n ')).toBe('codex-mcp')
    expect(cleanClientName('\u0007')).toBeNull()
    expect(cleanClientName('x'.repeat(200))).toHaveLength(64)
  })
})

describe('Codex config.toml', () => {
  const expected = { token: 'TOKEN', bridgePath: BRIDGE_PATH }

  it('resolves %USERPROFILE%\\.codex\\config.toml, or CODEX_HOME when set', () => {
    expect(codexConfigPath({}, String.raw`C:\Users\me`)).toBe(
      String.raw`C:\Users\me\.codex\config.toml`
    )
    expect(codexConfigPath({ CODEX_HOME: String.raw`D:\codex` }, String.raw`C:\Users\me`)).toBe(
      String.raw`D:\codex\config.toml`
    )
  })

  it('reports the state of Notely in the file', () => {
    expect(inspectCodexConfig(null, expected)).toBe('no-file')
    expect(inspectCodexConfig('model = "o4"\n', expected)).toBe('missing')
    expect(inspectCodexConfig('model = = 1', expected)).toBe('unreadable')
    expect(inspectCodexConfig(codexConfigToml('TOKEN', BRIDGE_PATH), expected)).toBe('configured')
    expect(inspectCodexConfig(codexConfigToml('OLD', BRIDGE_PATH), expected)).toBe('outdated')
    expect(inspectCodexConfig(codexConfigToml('TOKEN', 'C:\\old.cjs'), expected)).toBe('outdated')
    expect(configuredToken(codexConfigToml('OLD', BRIDGE_PATH))).toBe('OLD')
    expect(configuredToken('model = "x"')).toBeNull()
  })

  it('appends Notely and keeps every other line, comment and server as it was', () => {
    const original = [
      '# My Codex settings',
      'model = "gpt-5"',
      'approval_policy = "on-request"',
      '',
      '[mcp_servers.context7]',
      'command = "npx"',
      'args = ["-y", "@upstash/context7-mcp"] # docs',
      '',
      '[profiles.fast]',
      'model = "o4-mini"',
      ''
    ].join('\n')
    const next = upsertCodexConfig(original, 'TOKEN', BRIDGE_PATH)
    expect(next.startsWith(original.trimEnd())).toBe(true)
    expect(next.endsWith(`${codexConfigToml('TOKEN', BRIDGE_PATH)}\n`)).toBe(true)
    const doc = parse(next) as Record<string, Record<string, unknown>>
    expect(Object.keys(doc.mcp_servers)).toEqual(['context7', 'notely'])
    expect(inspectCodexConfig(next, expected)).toBe('configured')
  })

  it('replaces an older Notely entry, its env table included, in place of a duplicate', () => {
    const original = [
      'model = "gpt-5"',
      '',
      '[mcp_servers.notely]',
      'command = "node"',
      'args = ["C:\\\\old\\\\notely-mcp.cjs"]',
      'startup_timeout_sec = 30',
      '',
      '[mcp_servers.notely.env]',
      'NOTELY_MCP_TOKEN = "OLD"',
      '',
      '[mcp_servers.other]',
      'url = "https://example.invalid/mcp"',
      '',
      '[tui]',
      'notifications = true',
      ''
    ].join('\r\n')
    const next = upsertCodexConfig(original, 'TOKEN', BRIDGE_PATH)
    expect(next).not.toContain('OLD')
    expect(next).not.toContain('startup_timeout_sec')
    expect(next.match(/\[mcp_servers\.notely\]/g)).toHaveLength(1)
    // Windows line endings are kept.
    expect(next).toContain('[mcp_servers.other]\r\nurl = "https://example.invalid/mcp"\r\n')
    const doc = parse(next) as Record<string, unknown>
    expect(doc.tui).toEqual({ notifications: true })
    expect(inspectCodexConfig(next, expected)).toBe('configured')
  })

  it('does not touch a table header written inside a multi-line string', () => {
    const original = ['instructions = """', '[mcp_servers.notely]', '"""', ''].join('\n')
    const next = upsertCodexConfig(original, 'TOKEN', BRIDGE_PATH)
    expect((parse(next) as { instructions: string }).instructions).toBe('[mcp_servers.notely]\n')
    expect(inspectCodexConfig(next, expected)).toBe('configured')
  })

  it('refuses files it cannot edit safely', () => {
    expect(() => upsertCodexConfig('model = = 1', 'TOKEN', BRIDGE_PATH)).toThrow(CodexConfigError)
    const inline = '[mcp_servers]\nnotely = { command = "node" }\n'
    expect(inspectCodexConfig(inline, expected)).toBe('outdated')
    expect(() => upsertCodexConfig(inline, 'TOKEN', BRIDGE_PATH)).toThrow(
      /dotted keys or an inline/
    )
    const dotted = 'mcp_servers.notely.command = "node"\n'
    expect(() => upsertCodexConfig(dotted, 'TOKEN', BRIDGE_PATH)).toThrow(CodexConfigError)
  })

  describe('on disk', () => {
    let dir: string
    beforeEach(async () => {
      dir = await fs.mkdtemp(join(tmpdir(), 'notely-codex-'))
    })
    afterEach(async () => {
      await fs.rm(dir, { recursive: true, force: true })
    })

    it('creates the file and folder when Codex has none yet', async () => {
      const path = join(dir, '.codex', 'config.toml')
      const codex = new CodexConfigurator(path)
      expect((await codex.status(expected)).state).toBe('no-file')
      const outcome = await codex.configure('TOKEN', BRIDGE_PATH)
      expect(outcome).toMatchObject({ backupPath: null, changed: true })
      expect(outcome.status.state).toBe('configured')
      expect(await fs.readFile(path, 'utf8')).toBe(`${codexConfigToml('TOKEN', BRIDGE_PATH)}\n`)
    })

    it('backs the file up before changing it and leaves a current setup alone', async () => {
      const path = join(dir, 'config.toml')
      await fs.writeFile(path, 'model = "gpt-5"\n')
      const now = new Date(2026, 11, 23, 9, 5, 7)
      const codex = new CodexConfigurator(path, () => now)
      const outcome = await codex.configure('TOKEN', BRIDGE_PATH)
      expect(outcome.backupPath).toBe(backupPathFor(path, now))
      expect(outcome.backupPath).toMatch(/config\.toml\.notely-backup-20261223-090507$/)
      expect(await fs.readFile(outcome.backupPath!, 'utf8')).toBe('model = "gpt-5"\n')
      expect(await fs.readFile(path, 'utf8')).toContain('model = "gpt-5"\n\n[mcp_servers.notely]')

      const again = await codex.configure('TOKEN', BRIDGE_PATH)
      expect(again).toMatchObject({ changed: false, backupPath: null })
    })

    it('never writes a file it could not parse', async () => {
      const path = join(dir, 'config.toml')
      await fs.writeFile(path, 'model = = 1\n')
      const codex = new CodexConfigurator(path)
      expect((await codex.status(expected)).state).toBe('unreadable')
      await expect(codex.configure('TOKEN', BRIDGE_PATH)).rejects.toThrow(CodexConfigError)
      expect(await fs.readFile(path, 'utf8')).toBe('model = = 1\n')
      expect((await fs.readdir(dir)).length).toBe(1)
    })
  })
})

// Each test starts Node several times: slow when the whole suite runs in parallel.
describe('MCP connection test', { timeout: 30_000 }, () => {
  const token = randomBytes(32).toString('base64url')
  let pipePath: string
  let server: McpPipeServer
  const ping: McpTool = {
    name: 'ping_notely',
    title: 'Ping',
    description: 'Test tool',
    input: z.object({}),
    readOnly: true,
    run: async () => ({ ok: true })
  }

  beforeEach(async () => {
    pipePath = `\\\\.\\pipe\\notely-mcp-test-${randomBytes(6).toString('hex')}`
    server = new McpPipeServer({
      pipePath,
      token: () => token,
      createSession: () =>
        new McpSession({ tools: [ping], deps: {} as McpToolDeps, version: '9.9.9' })
    })
    await server.start()
  })

  afterEach(async () => {
    await server.stop()
  })

  const run = (overrides: { token?: string; pipe?: string; nodeCommand?: string } = {}) =>
    testMcpConnection({
      bridgePath: BRIDGE,
      token: overrides.token ?? token,
      nodeCommand: overrides.nodeCommand ?? process.execPath,
      env: {
        ...process.env,
        NOTELY_MCP_PIPE: overrides.pipe ?? pipePath,
        NOTELY_MCP_RETRY_MS: '100'
      },
      timeoutMs: 8_000
    })

  it('runs the bridge like a client and counts the tools', async () => {
    const result = await run()
    expect(result).toMatchObject({ ok: true, code: 'ok', toolCount: 1 })
    expect(result.nodeVersion).toBe(process.version)
  })

  it('reports a refused token, a closed Notely and a missing Node', async () => {
    expect((await run({ token: 'wrong-token-wrong-token' })).code).toBe('token-refused')
    expect((await run({ pipe: `${pipePath}-closed` })).code).toBe('not-running')
    expect((await run({ nodeCommand: 'node-that-does-not-exist-notely' })).code).toBe(
      'node-missing'
    )
  })

  it('says when Notely is open but every agent slot is taken', async () => {
    await server.stop()
    server = new McpPipeServer({
      pipePath,
      token: () => token,
      maxClients: 0,
      createSession: () =>
        new McpSession({ tools: [ping], deps: {} as McpToolDeps, version: '9.9.9' })
    })
    await server.start()
    expect((await run()).code).toBe('busy')
  })

  it('lists connected apps by the name they sent', async () => {
    const seen: Array<Array<string | null>> = []
    await server.stop()
    server = new McpPipeServer({
      pipePath,
      token: () => token,
      createSession: () =>
        new McpSession({ tools: [ping], deps: {} as McpToolDeps, version: '9.9.9' }),
      onClientsChanged: () => seen.push(server.clientNames)
    })
    await server.start()
    await run()
    expect(seen.some((names) => names.includes('notely-connection-test'))).toBe(true)
    await vi.waitFor(() => expect(server.clientNames).toEqual([]), { timeout: 3_000 })
  })
})
