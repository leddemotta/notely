import { createServer, type Server, type Socket } from 'node:net'
import { clientProof, generateNonce, sameDigest, serverProof } from './mcp-auth'
import type { McpSession } from './mcp-protocol'

/**
 * Local endpoint for MCP clients: a Windows named pipe (never a TCP port), so only processes on
 * this machine can reach it, and each connection must pass the token challenge before any
 * JSON-RPC message is read.
 *
 * Wire format: newline-delimited JSON.
 * 1. server → `{"notely":"mcp","nonce":S}`
 * 2. client → `{"nonce":C,"proof":HMAC(token,"client:S:C")}`
 * 3. server → `{"ok":true,"proof":HMAC(token,"server:S:C")}` (or `{"ok":false}` and close)
 * 4. JSON-RPC 2.0 messages, one per line, both ways.
 *
 * When every slot is taken the server sends `{"notely":"mcp","nonce":S,"busy":true,"limit":N}`
 * and closes, so the bridge can say why instead of looking like Notely is closed. The nonce keeps
 * older bridges (which require one) retrying instead of exiting.
 */

export const MCP_HANDSHAKE_TIMEOUT_MS = 5_000
/** Large enough for a big note, small enough to stop a runaway client. */
export const MCP_MAX_LINE_BYTES = 8 * 1024 * 1024
/**
 * Every agent session (each Claude Code window, Codex, the ChatGPT tunnel…) keeps one connection
 * open for as long as it runs, so the limit leaves room for many; it only stops a runaway client.
 */
export const MCP_MAX_CLIENTS = 32

export interface McpPipeServerOptions {
  pipePath: string
  /** Connections allowed at once (tests); MCP_MAX_CLIENTS by default. */
  maxClients?: number
  /** The current token; null refuses every client. Read on each connection (regenerate works). */
  token: () => string | null
  createSession: () => McpSession
  onClientsChanged?: (count: number) => void
  log?: (message: string, details?: Record<string, unknown>) => void
}

/** Splits a socket into lines; destroys it when a line grows past the limit. */
function readLines(socket: Socket, onLine: (line: string) => void): void {
  let buffer = ''
  socket.setEncoding('utf8')
  socket.on('data', (chunk: string) => {
    buffer += chunk
    if (buffer.length > MCP_MAX_LINE_BYTES) {
      socket.destroy()
      return
    }
    let index = buffer.indexOf('\n')
    while (index !== -1) {
      const line = buffer.slice(0, index).replace(/\r$/, '')
      buffer = buffer.slice(index + 1)
      if (line.trim().length > 0) onLine(line)
      index = buffer.indexOf('\n')
    }
  })
}

function send(socket: Socket, message: unknown): void {
  if (!socket.destroyed && socket.writable) socket.write(`${JSON.stringify(message)}\n`)
}

export class McpPipeServer {
  private server: Server | null = null
  private readonly clients = new Set<Socket>()
  private readonly pending = new Set<Socket>()
  private readonly sessions = new Map<Socket, McpSession>()

  constructor(private readonly options: McpPipeServerOptions) {}

  private get maxClients(): number {
    return this.options.maxClients ?? MCP_MAX_CLIENTS
  }

  get clientCount(): number {
    return this.clients.size
  }

  /** Names the connected clients sent in `initialize` (null until they did). */
  get clientNames(): Array<string | null> {
    return [...this.clients].map((socket) => this.sessions.get(socket)?.clientName ?? null)
  }

  get listening(): boolean {
    return this.server?.listening ?? false
  }

  start(): Promise<void> {
    if (this.server) return Promise.resolve()
    const server = createServer((socket) => this.accept(socket))
    // Above the client limit, so a full server can still answer "busy" before closing.
    server.maxConnections = this.maxClients * 2 + 1
    this.server = server
    return new Promise((resolve, reject) => {
      const fail = (error: Error) => {
        this.server = null
        reject(error)
      }
      server.once('error', fail)
      server.listen(this.options.pipePath, () => {
        server.off('error', fail)
        server.on('error', (error) =>
          this.options.log?.('MCP pipe error', { error: error.message })
        )
        this.options.log?.('MCP pipe listening')
        resolve()
      })
    })
  }

  async stop(): Promise<void> {
    const server = this.server
    this.server = null
    for (const socket of [...this.clients, ...this.pending]) socket.destroy()
    this.clients.clear()
    this.pending.clear()
    this.sessions.clear()
    this.options.onClientsChanged?.(0)
    if (!server) return
    await new Promise<void>((resolve) => server.close(() => resolve()))
    this.options.log?.('MCP pipe closed')
  }

  /** Drops every connected client (after the token was regenerated). */
  disconnectAll(): void {
    for (const socket of [...this.clients, ...this.pending]) socket.destroy()
  }

  private accept(socket: Socket): void {
    if (this.clients.size + this.pending.size >= this.maxClients) {
      this.options.log?.('MCP client refused (limit reached)', { limit: this.maxClients })
      socket.on('error', () => socket.destroy())
      send(socket, { notely: 'mcp', nonce: generateNonce(), busy: true, limit: this.maxClients })
      socket.end()
      setTimeout(() => socket.destroy(), 200).unref()
      return
    }
    this.pending.add(socket)
    const serverNonce = generateNonce()
    let session: McpSession | null = null
    let queue: Promise<void> = Promise.resolve()
    const timer = setTimeout(() => {
      if (!session) socket.destroy()
    }, MCP_HANDSHAKE_TIMEOUT_MS)

    socket.on('error', () => socket.destroy())
    socket.on('close', () => {
      clearTimeout(timer)
      this.pending.delete(socket)
      this.sessions.delete(socket)
      if (this.clients.delete(socket)) {
        this.options.log?.('MCP client disconnected')
        this.options.onClientsChanged?.(this.clients.size)
      }
    })

    send(socket, { notely: 'mcp', nonce: serverNonce })

    readLines(socket, (line) => {
      if (!session) {
        session = this.authenticate(socket, line, serverNonce)
        if (session) clearTimeout(timer)
        return
      }
      const active = session
      // Messages are answered in order, one after the other.
      queue = queue.then(async () => {
        let message: unknown
        try {
          message = JSON.parse(line)
        } catch {
          send(socket, {
            jsonrpc: '2.0',
            id: null,
            error: { code: -32700, message: 'Parse error' }
          })
          return
        }
        const reply = await active.handle(message)
        if (reply !== null) send(socket, reply)
      })
    })
  }

  private authenticate(socket: Socket, line: string, serverNonce: string): McpSession | null {
    const token = this.options.token()
    let hello: { nonce?: unknown; proof?: unknown } = {}
    try {
      hello = JSON.parse(line) as typeof hello
    } catch {
      // Falls through to the refusal below.
    }
    const clientNonce =
      typeof hello.nonce === 'string' && /^[A-Za-z0-9_-]{16,128}$/.test(hello.nonce)
        ? hello.nonce
        : null
    if (
      !token ||
      !clientNonce ||
      !sameDigest(clientProof(token, serverNonce, clientNonce), hello.proof)
    ) {
      this.options.log?.('MCP client refused (bad token)')
      send(socket, { ok: false })
      socket.end()
      setTimeout(() => socket.destroy(), 200).unref()
      return null
    }
    send(socket, { ok: true, proof: serverProof(token, serverNonce, clientNonce) })
    this.pending.delete(socket)
    this.clients.add(socket)
    this.options.log?.('MCP client connected')
    this.options.onClientsChanged?.(this.clients.size)
    const session = this.options.createSession()
    session.onInitialized = () => this.options.onClientsChanged?.(this.clients.size)
    this.sessions.set(socket, session)
    return session
  }
}
