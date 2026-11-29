import { lookup as dnsLookup, type LookupAddress } from 'node:dns'
import { request as httpRequest, type IncomingMessage } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { isIP, type LookupFunction } from 'node:net'
import type { Readable } from 'node:stream'
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib'
import * as cheerio from 'cheerio'
import { logger } from '@main/utils/logger'

/**
 * Fetches a page's title, description and favicon without executing any JavaScript.
 *
 * Safety (SSRF): only http/https; no credentials in URLs; the connection uses a custom DNS lookup
 * that rejects any non-public address, so the address that is checked is the address that is
 * connected to (no DNS-rebinding window); IP literals are checked directly; at most 5 redirects,
 * each re-validated; 10 s timeout; 2 MB of HTML and 512 KB per favicon. The vault is never read.
 */

export interface PageMetadata {
  title: string | null
  description: string | null
  faviconUrl: string | null
}

export interface FetchedFavicon {
  bytes: Buffer
  contentType: string
}

export class MetadataError extends Error {
  constructor(
    readonly code: 'INVALID_URL' | 'BLOCKED_ADDRESS' | 'NETWORK' | 'TOO_LARGE' | 'UNSUPPORTED',
    message: string
  ) {
    super(message)
    this.name = 'MetadataError'
  }
}

const MAX_HTML_BYTES = 2 * 1024 * 1024
const MAX_FAVICON_BYTES = 512 * 1024
const MAX_REDIRECTS = 5
const TIMEOUT_MS = 10_000
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) NotelyBookmarks/1.0'

function isBlockedIPv4(address: string): boolean {
  const [a, b, c] = address.split('.').map(Number)
  if (a === 0 || a === 10 || a === 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  if (a === 198 && (b === 18 || b === 19)) return true
  if (a === 198 && b === 51 && c === 100) return true
  if (a === 203 && b === 0 && c === 113) return true
  if (a >= 224) return true
  return false
}

/** Expands an IPv6 address into 8 numeric groups (handles `::` and embedded IPv4). */
export function expandIPv6(address: string): number[] | null {
  let value = address.toLowerCase().split('%')[0]
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(value)
  if (v4) {
    const parts = v4[1].split('.').map(Number)
    if (parts.some((part) => part > 255)) return null
    value =
      value.slice(0, -v4[1].length) +
      `${((parts[0] << 8) | parts[1]).toString(16)}:${((parts[2] << 8) | parts[3]).toString(16)}`
  }
  const halves = value.split('::')
  if (halves.length > 2) return null
  const head = halves[0] ? halves[0].split(':') : []
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : []
  const missing = 8 - head.length - tail.length
  if (halves.length === 1 && missing !== 0) return null
  if (missing < 0) return null
  const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...tail]
  const numbers = groups.map((group) => parseInt(group, 16))
  if (numbers.length !== 8 || numbers.some((group) => Number.isNaN(group) || group > 0xffff)) {
    return null
  }
  return numbers
}

function embeddedIPv4(high: number, low: number): string {
  return `${high >> 8}.${high & 0xff}.${low >> 8}.${low & 0xff}`
}

/** Returns true for addresses that must never be fetched (SSRF protection). */
export function isBlockedAddress(address: string): boolean {
  const version = isIP(address.split('%')[0])
  if (version === 4) return isBlockedIPv4(address)
  if (version !== 6) return true
  const g = expandIPv6(address)
  if (!g) return true
  const allZeroPrefix = (count: number) => g.slice(0, count).every((group) => group === 0)
  // :: and ::1
  if (allZeroPrefix(7) && (g[7] === 0 || g[7] === 1)) return true
  // IPv4-mapped ::ffff:a.b.c.d and IPv4-compatible ::a.b.c.d
  if (allZeroPrefix(5) && g[5] === 0xffff) return isBlockedIPv4(embeddedIPv4(g[6], g[7]))
  if (allZeroPrefix(6)) return true
  // NAT64 64:ff9b::/96 and 64:ff9b:1::/48 embed IPv4 addresses
  if (g[0] === 0x64 && g[1] === 0xff9b) return true
  // 6to4 2002::/16 embeds IPv4
  if (g[0] === 0x2002) return true
  // Teredo 2001:0::/32 and documentation 2001:db8::/32
  if (g[0] === 0x2001 && (g[1] === 0 || g[1] === 0xdb8)) return true
  // Unique local fc00::/7, link-local fe80::/10, site-local fec0::/10, multicast ff00::/8
  if ((g[0] & 0xfe00) === 0xfc00) return true
  if ((g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xffc0) === 0xfec0) return true
  if ((g[0] & 0xff00) === 0xff00) return true
  return false
}

/** Validates the URL shape and literal IP hosts (named hosts are checked at connect time). */
export async function assertSafeUrl(input: string): Promise<URL> {
  let url: URL
  try {
    url = new URL(input)
  } catch {
    throw new MetadataError('INVALID_URL', 'Invalid URL')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new MetadataError('UNSUPPORTED', 'Only http and https URLs can be fetched')
  }
  if (url.username || url.password) {
    throw new MetadataError('INVALID_URL', 'Credentials in URLs are not allowed')
  }
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    throw new MetadataError('BLOCKED_ADDRESS', 'Local addresses are not fetched')
  }
  if (isIP(host) && isBlockedAddress(host)) {
    throw new MetadataError('BLOCKED_ADDRESS', 'Private addresses are not fetched')
  }
  return url
}

/** DNS lookup used for every connection: rejects the request if any address is not public. */
export const safeLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) {
      callback(error, '', 0)
      return
    }
    const list = addresses as unknown as LookupAddress[]
    if (list.length === 0 || list.some((entry) => isBlockedAddress(entry.address))) {
      callback(new MetadataError('BLOCKED_ADDRESS', 'Private addresses are not fetched'), '', 0)
      return
    }
    if ((options as { all?: boolean }).all) {
      ;(callback as unknown as (err: null, addresses: LookupAddress[]) => void)(null, list)
    } else {
      callback(null, list[0].address, list[0].family)
    }
  })
}

interface SafeResponse {
  status: number
  contentType: string
  body: Readable
}

function requestOnce(url: URL, accept: string): Promise<{ message: IncomingMessage }> {
  return new Promise((resolvePromise, reject) => {
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest
    const request = send(
      url,
      {
        method: 'GET',
        lookup: safeLookup,
        timeout: TIMEOUT_MS,
        headers: {
          'user-agent': USER_AGENT,
          accept,
          'accept-language': 'en,pt;q=0.8',
          'accept-encoding': 'gzip, deflate, br'
        }
      },
      (message) => resolvePromise({ message })
    )
    request.on('timeout', () => request.destroy(new MetadataError('NETWORK', 'Request timed out')))
    request.on('error', (error) =>
      reject(
        error instanceof MetadataError
          ? error
          : new MetadataError('NETWORK', error.message || 'Request failed')
      )
    )
    request.end()
  })
}

function decoded(message: IncomingMessage): Readable {
  const encoding = String(message.headers['content-encoding'] ?? '').toLowerCase()
  if (encoding === 'gzip') return message.pipe(createGunzip())
  if (encoding === 'deflate') return message.pipe(createInflate())
  if (encoding === 'br') return message.pipe(createBrotliDecompress())
  return message
}

/** Performs a GET with manual, re-validated redirects. */
export async function safeFetch(
  input: string,
  accept: string
): Promise<{ response: SafeResponse; finalUrl: URL }> {
  let current = await assertSafeUrl(input)
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const { message } = await requestOnce(current, accept)
    const status = message.statusCode ?? 0
    if (status >= 300 && status < 400) {
      const location = message.headers.location
      message.resume()
      if (!location) throw new MetadataError('NETWORK', 'Redirect without location')
      current = await assertSafeUrl(new URL(location, current).toString())
      continue
    }
    if (status < 200 || status >= 300) {
      message.resume()
      throw new MetadataError('NETWORK', `HTTP ${status}`)
    }
    return {
      response: {
        status,
        contentType: String(message.headers['content-type'] ?? ''),
        body: decoded(message)
      },
      finalUrl: current
    }
  }
  throw new MetadataError('NETWORK', 'Too many redirects')
}

async function readLimited(body: Readable, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of body) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array)
    total += buffer.byteLength
    if (total > limit) {
      body.destroy()
      throw new MetadataError('TOO_LARGE', 'Response is too large')
    }
    chunks.push(buffer)
  }
  return Buffer.concat(chunks)
}

function clean(text: string | undefined | null, max: number): string | null {
  if (!text) return null
  const value = text.replace(/\s+/g, ' ').trim()
  return value.length > 0 ? value.slice(0, max) : null
}

export async function fetchPageMetadata(input: string): Promise<PageMetadata> {
  const { response, finalUrl } = await safeFetch(
    input,
    'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5'
  )
  if (!/text\/html|application\/xhtml\+xml/i.test(response.contentType)) {
    response.body.destroy()
    return {
      title: null,
      description: null,
      faviconUrl: new URL('/favicon.ico', finalUrl).toString()
    }
  }
  const html = (await readLimited(response.body, MAX_HTML_BYTES)).toString('utf8')
  const $ = cheerio.load(html, { scriptingEnabled: false })

  const title =
    clean($('meta[property="og:title"]').attr('content'), 300) ??
    clean($('meta[name="twitter:title"]').attr('content'), 300) ??
    clean($('title').first().text(), 300)
  const description =
    clean($('meta[name="description"]').attr('content'), 2000) ??
    clean($('meta[property="og:description"]').attr('content'), 2000) ??
    clean($('meta[name="twitter:description"]').attr('content'), 2000)

  const iconHref =
    $('link[rel~="icon"]').first().attr('href') ??
    $('link[rel="shortcut icon"]').first().attr('href') ??
    $('link[rel="apple-touch-icon"]').first().attr('href')
  let faviconUrl: string | null
  try {
    faviconUrl = new URL(iconHref ?? '/favicon.ico', finalUrl).toString()
  } catch {
    faviconUrl = null
  }
  return { title, description, faviconUrl }
}

export async function fetchFavicon(url: string): Promise<FetchedFavicon | null> {
  try {
    const { response } = await safeFetch(url, 'image/*')
    const contentType = response.contentType.split(';')[0].trim().toLowerCase()
    if (!contentType.startsWith('image/')) {
      response.body.destroy()
      return null
    }
    const bytes = await readLimited(response.body, MAX_FAVICON_BYTES)
    if (bytes.byteLength === 0) return null
    return { bytes, contentType }
  } catch (error) {
    logger.debug('Favicon fetch skipped', {
      error: error instanceof Error ? error.message : String(error)
    })
    return null
  }
}

export const FAVICON_EXTENSIONS: Record<string, string> = {
  'image/png': '.png',
  'image/x-icon': '.ico',
  'image/vnd.microsoft.icon': '.ico',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/svg+xml': '.svg',
  'image/webp': '.webp'
}
