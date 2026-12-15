#!/usr/bin/env node
'use strict'

/**
 * Notely MCP bridge.
 *
 * MCP clients (Claude Code, Claude Desktop…) start this script with Node and talk to it over
 * stdin/stdout. It connects to the running Notely app through a local Windows named pipe, proves
 * it knows the access token (without sending it) and then relays JSON-RPC messages both ways.
 *
 * Environment:
 *   NOTELY_MCP_TOKEN  access token copied from Notely › Settings › AI agents (required)
 *   NOTELY_MCP_PIPE   pipe path override (tests); defaults to \\.\pipe\notely-mcp-<user>
 *
 * Only Node built-ins are used, so the script runs as is from the Notely install folder.
 */

const net = require('node:net')
const os = require('node:os')
const crypto = require('node:crypto')

const MAX_LINE_BYTES = 8 * 1024 * 1024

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

function fail(message) {
  process.stderr.write('[notely-mcp] ' + message + '\n')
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

  const socket = net.connect(path)
  const clientNonce = crypto.randomBytes(24).toString('base64url')
  let serverNonce = null
  let ready = false
  /** stdin lines received before the handshake finished. */
  const waiting = []

  socket.on('error', (error) => {
    if (error && (error.code === 'ENOENT' || error.code === 'ECONNREFUSED')) {
      fail('Notely is not running, or "AI agents" is turned off in Notely > Settings.')
    }
    fail('Connection to Notely failed: ' + (error && error.message ? error.message : error))
  })
  socket.on('close', () => process.exit(ready ? 0 : 1))

  lineReader(socket, (line) => {
    if (ready) {
      process.stdout.write(line + '\n')
      return
    }
    let message
    try {
      message = JSON.parse(line)
    } catch {
      fail('Unexpected answer from Notely')
    }
    if (serverNonce === null) {
      if (!message || message.notely !== 'mcp' || typeof message.nonce !== 'string') {
        fail('Unexpected answer from Notely')
      }
      serverNonce = message.nonce
      const proof = hmac(token, 'client:' + serverNonce + ':' + clientNonce)
      socket.write(JSON.stringify({ nonce: clientNonce, proof: proof }) + '\n')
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
    for (const pending of waiting.splice(0)) socket.write(pending + '\n')
  })

  lineReader(process.stdin, (line) => {
    if (ready) socket.write(line + '\n')
    else waiting.push(line)
  })
  process.stdin.on('end', () => socket.end())
}

main()
