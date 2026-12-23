import { spawn } from 'node:child_process'
import type { McpTestResult } from '@shared/schemas/mcp'
import { MCP_TEST_CLIENT_NAME, MCP_TOKEN_ENV } from '@shared/utils/mcp-config'

/**
 * Runs the bridge exactly as an MCP client does (`node <bridge>` with the token in the
 * environment), sends `initialize` and `tools/list`, and reports what happened. This checks the
 * whole path an agent uses: Node on the PATH, the bridge script, the token and the running pipe.
 */

export interface ConnectionTestOptions {
  bridgePath: string
  token: string
  /** `node` by default (looked up on the PATH, as the clients do). */
  nodeCommand?: string
  env?: NodeJS.ProcessEnv
  timeoutMs?: number
}

const MIN_NODE_MAJOR = 18

type Code = McpTestResult['code']

function result(code: Code, started: number, extra: Partial<McpTestResult> = {}): McpTestResult {
  return {
    ok: code === 'ok',
    code,
    nodeVersion: null,
    toolCount: 0,
    durationMs: Math.max(0, Math.round(Date.now() - started)),
    ...extra
  }
}

/** `node -p process.version`, or null when Node cannot be started. */
function nodeVersion(command: string, env: NodeJS.ProcessEnv, timeoutMs: number) {
  return new Promise<string | null>((resolve) => {
    let output = ''
    let child: ReturnType<typeof spawn>
    try {
      child = spawn(command, ['-p', 'process.version'], { env, windowsHide: true })
    } catch {
      resolve(null)
      return
    }
    const timer = setTimeout(() => {
      child.kill()
      resolve(null)
    }, timeoutMs)
    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk: string) => (output += chunk))
    child.on('error', () => {
      clearTimeout(timer)
      resolve(null)
    })
    child.on('exit', (code) => {
      clearTimeout(timer)
      const version = output.trim()
      resolve(code === 0 && /^v\d+/.test(version) ? version : null)
    })
  })
}

export async function testMcpConnection(options: ConnectionTestOptions): Promise<McpTestResult> {
  const started = Date.now()
  const command = options.nodeCommand ?? 'node'
  const timeoutMs = options.timeoutMs ?? 10_000
  const baseEnv = options.env ?? process.env

  const version = await nodeVersion(command, baseEnv, timeoutMs)
  if (!version) return result('node-missing', started)
  if (Number(version.slice(1).split('.')[0]) < MIN_NODE_MAJOR) {
    return result('node-too-old', started, { nodeVersion: version })
  }

  return new Promise<McpTestResult>((resolve) => {
    let settled = false
    let stdout = ''
    let stderr = ''
    const child = spawn(command, [options.bridgePath], {
      env: { ...baseEnv, [MCP_TOKEN_ENV]: options.token },
      windowsHide: true
    })
    const finish = (code: Code, toolCount = 0) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      child.stdin.end()
      setTimeout(() => child.kill(), 500).unref()
      resolve(result(code, started, { nodeVersion: version, toolCount }))
    }
    const timer = setTimeout(() => finish('timeout'), timeoutMs)
    const send = (message: unknown) => {
      if (child.stdin.writable) child.stdin.write(`${JSON.stringify(message)}\n`)
    }

    let offline = false
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk
      let index = stdout.indexOf('\n')
      while (index !== -1) {
        const line = stdout.slice(0, index).trim()
        stdout = stdout.slice(index + 1)
        index = stdout.indexOf('\n')
        let message: { id?: unknown; result?: Record<string, unknown>; error?: unknown }
        try {
          message = JSON.parse(line) as typeof message
        } catch {
          continue
        }
        if (message.id === 1) {
          if (message.error || !message.result) return finish('failed')
          const server = message.result.serverInfo as { version?: unknown } | undefined
          // The bridge answers `initialize` itself while Notely is closed or "AI agents" is off.
          offline = server?.version === 'offline'
          send({ jsonrpc: '2.0', method: 'notifications/initialized' })
          send({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
        } else if (message.id === 2) {
          const tools = (message.result?.tools as unknown[] | undefined) ?? []
          // The bridge logs why it is offline: Notely closed, or open with every slot taken.
          if (offline || tools.length === 0) {
            return finish(/too many AI agents connected/i.test(stderr) ? 'busy' : 'not-running')
          }
          return finish('ok', tools.length)
        }
      }
    })
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk
      if (/refused the access token/i.test(stderr)) finish('token-refused')
    })
    child.on('error', () => finish('node-missing'))
    child.on('exit', () => {
      if (/refused the access token/i.test(stderr)) finish('token-refused')
      else finish('failed')
    })

    send({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: MCP_TEST_CLIENT_NAME, version: '1' }
      }
    })
  })
}
