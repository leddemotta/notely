import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { argon2id } from 'hash-wasm'
import { z } from 'zod'

/**
 * Cryptographic primitives of the vault. Pure Node code (no Electron) so it can be unit-tested.
 *
 * - Key derivation: Argon2id (hash-wasm), 32-byte output.
 * - Encryption: AES-256-GCM, 12-byte random nonce per message, 16-byte tag, caller-provided AAD.
 * - Randomness: crypto.randomBytes only.
 */

export const KEY_BYTES = 32
export const SALT_BYTES = 16
export const NONCE_BYTES = 12

export const kdfParamsSchema = z.object({
  algorithm: z.literal('argon2id'),
  // Upper bounds stop a crafted keyring/backup from exhausting memory or CPU during Argon2.
  memoryKiB: z
    .number()
    .int()
    .min(1024)
    .max(256 * 1024),
  iterations: z.number().int().min(1).max(10),
  parallelism: z.number().int().min(1).max(4),
  salt: z.string().min(16)
})
export type KdfParams = z.infer<typeof kdfParamsSchema>
export type KdfCost = Omit<KdfParams, 'algorithm' | 'salt'>

/** OWASP-recommended Argon2id cost for the master password (64 MiB, 3 passes). */
export const MASTER_KDF_COST: KdfCost = { memoryKiB: 64 * 1024, iterations: 3, parallelism: 1 }
/** Cheaper cost for the PIN: the PIN layer is additionally bound to the device (DPAPI). */
export const PIN_KDF_COST: KdfCost = { memoryKiB: 19 * 1024, iterations: 2, parallelism: 1 }

export const sealedSchema = z.object({
  nonce: z.string().min(1),
  tag: z.string().min(1),
  data: z.string()
})
export type Sealed = z.infer<typeof sealedSchema>

export class VaultCryptoError extends Error {
  constructor(message = 'Decryption failed') {
    super(message)
    this.name = 'VaultCryptoError'
  }
}

export function newKdfParams(cost: KdfCost): KdfParams {
  return { algorithm: 'argon2id', ...cost, salt: randomBytes(SALT_BYTES).toString('base64') }
}

export function randomKey(): Buffer {
  return randomBytes(KEY_BYTES)
}

/** Derives a 32-byte key from a secret (master password or PIN). The caller must wipe it. */
export async function deriveKey(secret: string, params: KdfParams): Promise<Buffer> {
  const output = await argon2id({
    password: secret.normalize('NFC'),
    salt: Buffer.from(params.salt, 'base64'),
    parallelism: params.parallelism,
    iterations: params.iterations,
    memorySize: params.memoryKiB,
    hashLength: KEY_BYTES,
    outputType: 'binary'
  })
  return Buffer.from(output.buffer, output.byteOffset, output.byteLength)
}

export function seal(key: Buffer, plaintext: Buffer, aad: string): Sealed {
  if (key.length !== KEY_BYTES) throw new VaultCryptoError('Invalid key length')
  const nonce = randomBytes(NONCE_BYTES)
  const cipher = createCipheriv('aes-256-gcm', key, nonce)
  cipher.setAAD(Buffer.from(aad, 'utf8'))
  const data = Buffer.concat([cipher.update(plaintext), cipher.final()])
  return {
    nonce: nonce.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: data.toString('base64')
  }
}

/** Decrypts and authenticates; throws VaultCryptoError on a wrong key, wrong AAD or tampering. */
export function open(key: Buffer, sealed: Sealed, aad: string): Buffer {
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(sealed.nonce, 'base64'))
    decipher.setAAD(Buffer.from(aad, 'utf8'))
    decipher.setAuthTag(Buffer.from(sealed.tag, 'base64'))
    return Buffer.concat([decipher.update(Buffer.from(sealed.data, 'base64')), decipher.final()])
  } catch {
    throw new VaultCryptoError()
  }
}

export function sealText(key: Buffer, value: string, aad: string): Sealed {
  const buffer = Buffer.from(value, 'utf8')
  try {
    return seal(key, buffer, aad)
  } finally {
    wipe(buffer)
  }
}

export function openText(key: Buffer, sealed: Sealed, aad: string): string {
  const buffer = open(key, sealed, aad)
  try {
    return buffer.toString('utf8')
  } finally {
    wipe(buffer)
  }
}

/** Overwrites a buffer with zeros (best effort: JS strings cannot be wiped). */
export function wipe(buffer: Buffer | null | undefined): void {
  buffer?.fill(0)
}
