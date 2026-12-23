#!/usr/bin/env node
'use strict'

/**
 * Notely MCP bridge.
 *
 * MCP clients (Claude Code, Claude Desktop…) start this script with Node and talk to it over
 * stdin/stdout. It connects to the running Notely app through a local Windows named pipe, proves
 * it knows the access token (without sending it) and then relays JSON-RPC messages both ways.
 *
 * The bridge outlives Notely: when the app is closed, restarted or not open yet, it stays up for
 * the client, answers what it can on its own (no tools while Notely is closed) and checks the pipe
 * again every few seconds. Once Notely is back it replays the client's `initialize` on the new
 * connection and sends `notifications/tools/list_changed`, so the client reloads the tools without
 * having to restart the server. A refused token or a pipe that cannot prove it is Notely still
 * ends the bridge.
 *
 * Environment:
 *   NOTELY_MCP_TOKEN     access token copied from Notely › Settings › AI agents (required)
 *   NOTELY_MCP_PIPE      pipe path override (tests); defaults to \\.\pipe\notely-mcp-<user>
 *   NOTELY_MCP_RETRY_MS  how often to look for Notely while it is closed (tests); default 2000
 *
 * Only Node built-ins are used, so the script runs as is from the Notely install folder.
 */

const net = require('node:net')
const os = require('node:os')
const crypto = require('node:crypto')

const MAX_LINE_BYTES = 8 * 1024 * 1024
const OFFLINE_MESSAGE =
  'Notely is not running, or "AI agents" is turned off in Notely > Settings. Open Notely and try again.'
/** Notely answered but every connection slot is taken (the Settings test looks for this text). */
function busyMessage(limit) {
  return (
    'Notely already has too many AI agents connected' +
    (limit ? ' (limit ' + limit + ')' : '') +
    '. Close agent sessions you no longer use (old Claude Code or Codex windows) and try again.'
  )
}
/** JSON-RPC "server error" code for calls made while Notely is closed. */
const NOT_RUNNING = -32000
/** Protocol versions the offline answer to `initialize` may echo (same list as the app). */
const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05']
/** Ids of the requests the bridge sends on its own (replayed `initialize`). */
const INTERNAL_ID_PREFIX = 'notely-bridge:'

function pipeName(username) {
  const safe =
    String(username)
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '_')
      .slice(0, 64) || 'user'
  return '\\\\.\\pipe\\notely-mcp-' + safe
}

function hmac(token, text) {
  return crypto.createHmac('sha256', token).update(text).digest('hex')
}

function log(message) {
  process.stderr.write('[notely-mcp] ' + message + '\n')
}

function fail(message) {
  log(message)
  process.exit(1)
}

function lineReader(stream, onLine) {
  let buffer = ''
  stream.setEncoding('utf8')
  stream.on('data', (chunk) => {
    buffer += chunk
    if (buffer.length > MAX_LINE_BYTES) fail('Message too large')
    let index = buffer.indexOf('\n')
    while (index !== -1) {
      const line = buffer.slice(0, index).replace(/\r$/, '')
      buffer = buffer.slice(index + 1)
      if (line.trim().length > 0) onLine(line)
      index = buffer.indexOf('\n')
    }
  })
}

function parse(line) {
  try {
    return JSON.parse(line)
  } catch {
    return undefined
  }
}

function isRequest(message) {
  return (
    message !== null &&
    typeof message === 'object' &&
    typeof message.method === 'string' &&
    message.id !== undefined
  )
}

function isNotification(message) {
  return (
    message !== null &&
    typeof message === 'object' &&
    typeof message.method === 'string' &&
    message.id === undefined
  )
}

function main() {
  const token = (process.env.NOTELY_MCP_TOKEN || '').trim()
  if (!token)
    fail('NOTELY_MCP_TOKEN is not set. Copy the setup from Notely > Settings > AI agents.')
  let username = 'user'
  try {
    username = os.userInfo().username
  } catch {
    // Keeps the default.
  }
  const path = process.env.NOTELY_MCP_PIPE || pipeName(username)
  const retryMs = Math.max(50, Number(process.env.NOTELY_MCP_RETRY_MS) || 2000)

  /** The authenticated connection to Notely, or null while it is closed. */
  let socket = null
  /** A connection attempt in progress (resolves to true once authenticated). */
  let connecting = null
  /** Client lines waiting for the connection attempt to finish. */
  let waiting = []
  /** Ids of client requests sent to Notely and not answered yet. */
  const inFlight = new Set()
  /** The client's `initialize` params, replayed on every new connection to Notely. */
  let initParams = null
  /** Id of the client's `initialize` while Notely answers it. */
  let initId
  /** The client got its `initialize` answer (from Notely or from the bridge). */
  let initialized = false
  /** The client sent `notifications/initialized`. */
  let clientReady = false
  let retryTimer = null
  let internalId = 0
  let offlineLogged = false
  /** Why the last attempt failed: null (closed) or the limit Notely reported when it was full. */
  let busyLimit = null
  /** Explains the state to the client: closed, or open but full. */
  const unavailable = () => (busyLimit === null ? OFFLINE_MESSAGE : busyMessage(busyLimit))
  let stdinClosed = false

  const reply = (message) => process.stdout.write(JSON.stringify(message) + '\n')
  const replyError = (id, message) =>
    reply({ jsonrpc: '2.0', id, error: { code: NOT_RUNNING, message } })

  /** What the bridge answers on its own while Notely is closed. */
  function answerOffline(message) {
    if (isNotification(message)) {
      if (message.method === 'notifications/initialized') clientReady = true
      return
    }
    if (!isRequest(message)) return
    switch (message.method) {
      case 'initialize': {
        const requested = message.params && message.params.protocolVersion
        initParams = message.params || {}
        initialized = true
        reply({
          jsonrpc: '2.0',
          id: message.id,
          result: {
            protocolVersion: PROTOCOL_VERSIONS.includes(requested)
              ? requested
              : PROTOCOL_VERSIONS[0],
            capabilities: { tools: { listChanged: true } },
            serverInfo: { name: 'notely', title: 'Notely', version: 'offline' },
            instructions:
              busyLimit === null
                ? 'Notely is not open right now, so no tools are listed. They appear as soon as Notely is opened with "AI agents" turned on.'
                : busyMessage(busyLimit) + ' The tools appear as soon as a slot frees up.'
          }
        })
        return
      }
      case 'ping':
        reply({ jsonrpc: '2.0', id: message.id, result: {} })
        return
      case 'tools/list':
        reply({ jsonrpc: '2.0', id: message.id, result: { tools: [] } })
        return
      default:
        replyError(message.id, unavailable())
    }
  }

  /** Sends one client line to Notely, keeping track of what is asked. */
  function forward(line, message) {
    if (isRequest(message)) {
      inFlight.add(message.id)
      if (message.method === 'initialize') {
        initParams = message.params || {}
        initId = message.id
      }
    } else if (isNotification(message) && message.method === 'notifications/initialized') {
      clientReady = true
    }
    socket.write(line + '\n')
  }

  /** A line from Notely: swallow answers to the bridge's own requests, pass the rest on. */
  function fromNotely(line) {
    const message = parse(line)
    if (message && typeof message.id === 'string' && message.id.startsWith(INTERNAL_ID_PREFIX)) {
      return
    }
    if (message && message.id !== undefined && message.method === undefined) {
      inFlight.delete(message.id)
      if (message.id === initId && message.result) {
        initId = undefined
        initialized = true
        // The bridge tells the client when the tools change (Notely closed or reopened).
        const capabilities = message.result.capabilities || {}
        message.result.capabilities = { ...capabilities, tools: { listChanged: true } }
        process.stdout.write(JSON.stringify(message) + '\n')
        return
      }
    }
    process.stdout.write(line + '\n')
  }

  /** Notely went away: answer what it will never answer and look for it again. */
  function onDisconnect() {
    socket = null
    if (stdinClosed) process.exit(0)
    for (const id of inFlight) replyError(id, 'Notely closed the connection. ' + OFFLINE_MESSAGE)
    inFlight.clear()
    if (initId !== undefined) initId = undefined
    if (initialized) reply({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' })
    scheduleRetry()
  }

  function scheduleRetry() {
    if (retryTimer !== null || stdinClosed) return
    retryTimer = setTimeout(() => {
      retryTimer = null
      if (socket === null && connecting === null) void connect()
    }, retryMs)
  }

  /** Opens the pipe and does the token handshake; resolves to true once authenticated. */
  function connect() {
    connecting = new Promise((resolveConnect) => {
      const candidate = net.connect(path)
      const clientNonce = crypto.randomBytes(24).toString('base64url')
      let serverNonce = null
      let ready = false
      let settled = false
      /** `busy` is the limit Notely reported when it refused because it was full. */
      const settle = (ok, busy = null) => {
        if (settled) return
        settled = true
        connecting = null
        resolveConnect(ok)
        if (ok) onConnected(candidate)
        else onConnectFailed(busy)
      }

      candidate.on('error', (error) => {
        if (ready) return // `close` follows and handles it.
        if (error && error.code !== 'ENOENT' && error.code !== 'ECONNREFUSED') {
          log('Connection to Notely failed: ' + (error.message || error))
        }
        settle(false)
      })
      candidate.on('close', () => {
        if (ready) {
          if (socket === candidate) onDisconnect()
        } else {
          settle(false)
        }
      })

      lineReader(candidate, (line) => {
        if (ready) {
          fromNotely(line)
          return
        }
        const message = parse(line)
        if (serverNonce === null && message && message.notely === 'mcp' && message.busy === true) {
          // Notely is open but every slot is taken: wait and try again, like when it is closed.
          const limit = Number.isInteger(message.limit) && message.limit > 0 ? message.limit : 0
          settle(false, limit)
          candidate.destroy()
          return
        }
        if (serverNonce === null) {
          if (!message || message.notely !== 'mcp' || typeof message.nonce !== 'string') {
            fail('Unexpected answer from Notely')
          }
          serverNonce = message.nonce
          const proof = hmac(token, 'client:' + serverNonce + ':' + clientNonce)
          candidate.write(JSON.stringify({ nonce: clientNonce, proof: proof }) + '\n')
          return
        }
        if (!message || message.ok !== true) {
          fail(
            'Notely refused the access token. Copy the current setup from Notely > Settings > AI agents.'
          )
        }
        const expected = hmac(token, 'server:' + serverNonce + ':' + clientNonce)
        const received = typeof message.proof === 'string' ? message.proof : ''
        if (
          received.length !== expected.length ||
          !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received))
        ) {
          // Something else is listening on the pipe name: never talk to it.
          fail('The pipe did not prove it is Notely; refusing to continue.')
        }
        ready = true
        settle(true)
      })
    })
    return connecting
  }

  function onConnected(candidate) {
    socket = candidate
    if (offlineLogged) log('Connected to Notely again.')
    offlineLogged = false
    busyLimit = null
    // A client that already got its `initialize` answer (from an earlier connection or from the
    // bridge) does not send it again: replay it so Notely's new session is ready, then tell the
    // client to reload the tools.
    const reconnected = initialized
    if (reconnected) {
      internalId += 1
      socket.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: INTERNAL_ID_PREFIX + 'initialize:' + internalId,
          method: 'initialize',
          params: initParams || {}
        }) + '\n'
      )
      if (clientReady) {
        socket.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n')
      }
    }
    for (const line of waiting.splice(0)) forward(line, parse(line))
    if (reconnected) reply({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' })
    if (stdinClosed) socket.end()
  }

  function onConnectFailed(busy) {
    const changed = (busy === null) !== (busyLimit === null)
    busyLimit = busy
    // Logged once per state (closed or full), not on every retry.
    if (!offlineLogged || changed) log(unavailable() + ' Waiting for it…')
    offlineLogged = true
    for (const line of waiting.splice(0)) {
      const message = parse(line)
      if (message !== undefined) answerOffline(message)
    }
    if (stdinClosed) process.exit(0)
    scheduleRetry()
  }

  lineReader(process.stdin, (line) => {
    if (socket !== null) {
      forward(line, parse(line))
      return
    }
    waiting.push(line)
    if (connecting === null) {
      if (retryTimer !== null) {
        clearTimeout(retryTimer)
        retryTimer = null
      }
      void connect()
    }
  })
  process.stdin.on('end', () => {
    stdinClosed = true
    if (retryTimer !== null) clearTimeout(retryTimer)
    if (socket !== null) {
      socket.on('close', () => process.exit(0))
      socket.end()
    } else if (connecting === null && waiting.length === 0) {
      process.exit(0)
    }
  })

  void connect()
}

main()
