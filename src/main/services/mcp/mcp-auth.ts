import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { dirname } from 'node:path'

/**
 * Access token for the MCP pipe, and the challenge–response both ends run with it.
 *
 * The token is never sent over the pipe: each side proves it knows it with an HMAC over two
 * random nonces. A process that squats the pipe name before Notely starts therefore learns
 * nothing, and the bridge refuses a server that cannot prove the token either.
 *
 * On disk the token is encrypted with the Windows account key (DPAPI through Electron's
 * safeStorage), so it is useless when copied to another account or machine.
 */

/** Protects the token at rest (safeStorage in the app; a fake in tests). */
export interface TokenProtector {
  isAvailable: () => boolean | Promise<boolean>
  encrypt: (plain: string) => Promise<Buffer>
  decrypt: (data: Buffer) => Promise<string>
}

export const MCP_TOKEN_BYTES = 32

export function generateToken(): string {
  return randomBytes(MCP_TOKEN_BYTES).toString('base64url')
}

export function generateNonce(): string {
  return randomBytes(24).toString('base64url')
}

/** What the client sends: proves the token without revealing it. */
export function clientProof(token: string, serverNonce: string, clientNonce: string): string {
  return createHmac('sha256', token).update(`client:${serverNonce}:${clientNonce}`).digest('hex')
}

/** What the server answers: proves it is the real Notely (it knows the token too). */
export function serverProof(token: string, serverNonce: string, clientNonce: string): string {
  return createHmac('sha256', token).update(`server:${serverNonce}:${clientNonce}`).digest('hex')
}

/** Constant-time comparison of two hex digests (false for anything malformed). */
export function sameDigest(expected: string, received: unknown): boolean {
  if (typeof received !== 'string' || !/^[0-9a-f]{64}$/.test(received)) return false
  return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(received, 'hex'))
}

export class McpTokenStore {
  private cached: string | null = null

  constructor(
    private readonly file: string,
    private readonly protector: TokenProtector
  ) {}

  /** The current token, or null when none was ever created (or it cannot be read). */
  async read(): Promise<string | null> {
    if (this.cached) return this.cached
    const data = await fs.readFile(this.file).catch(() => null)
    if (!data || !(await this.protector.isAvailable())) return null
    try {
      const token = (await this.protector.decrypt(data)).trim()
      if (token.length < 32) return null
      this.cached = token
      return token
    } catch {
      return null
    }
  }

  /** The current token, creating one on first use. */
  async ensure(): Promise<string> {
    return (await this.read()) ?? (await this.regenerate())
  }

  /** Replaces the token: clients configured with the old one can no longer connect. */
  async regenerate(): Promise<string> {
    if (!(await this.protector.isAvailable())) {
      throw new Error('Windows data protection is not available')
    }
    const token = generateToken()
    const encrypted = await this.protector.encrypt(token)
    await fs.mkdir(dirname(this.file), { recursive: true })
    const temporary = `${this.file}.tmp`
    await fs.writeFile(temporary, encrypted)
    await fs.rename(temporary, this.file)
    this.cached = token
    return token
  }
}
