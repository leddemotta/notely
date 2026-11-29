import { z } from 'zod'

export const passwordGeneratorOptionsSchema = z.object({
  length: z.number().int().min(8).max(128).default(20),
  uppercase: z.boolean().default(true),
  lowercase: z.boolean().default(true),
  numbers: z.boolean().default(true),
  symbols: z.boolean().default(true),
  excludeAmbiguous: z.boolean().default(false)
})

export type PasswordGeneratorOptions = z.infer<typeof passwordGeneratorOptionsSchema>

export const DEFAULT_PASSWORD_OPTIONS: PasswordGeneratorOptions =
  passwordGeneratorOptionsSchema.parse({})

const UPPERCASE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const LOWERCASE = 'abcdefghijklmnopqrstuvwxyz'
const NUMBERS = '0123456789'
const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.<>?'
/** Characters that are easy to confuse with each other in most fonts. */
const AMBIGUOUS = new Set('Il1O0o|`\'"{}[]()<>;:,.')

/** A source of uniformly distributed random bytes. Must be cryptographically secure. */
export type RandomBytes = (length: number) => Uint8Array

function defaultRandomBytes(length: number): Uint8Array {
  const cryptoApi = globalThis.crypto
  if (!cryptoApi || typeof cryptoApi.getRandomValues !== 'function') {
    throw new Error('A cryptographically secure random source is not available')
  }
  return cryptoApi.getRandomValues(new Uint8Array(length))
}

/**
 * Returns an integer in [0, max) with no modulo bias, using rejection sampling over random bytes.
 */
function secureRandomInt(max: number, randomBytes: RandomBytes): number {
  if (max <= 0 || max > 0x1_0000_0000) throw new RangeError('max out of range')
  const limit = Math.floor(0x1_0000_0000 / max) * max
  for (;;) {
    const bytes = randomBytes(4)
    const value = ((bytes[0] << 24) >>> 0) + (bytes[1] << 16) + (bytes[2] << 8) + bytes[3]
    if (value < limit) return value % max
  }
}

function filterAmbiguous(alphabet: string, exclude: boolean): string {
  if (!exclude) return alphabet
  return Array.from(alphabet)
    .filter((char) => !AMBIGUOUS.has(char))
    .join('')
}

export function buildCharacterSets(options: PasswordGeneratorOptions): string[] {
  const sets: string[] = []
  if (options.uppercase) sets.push(filterAmbiguous(UPPERCASE, options.excludeAmbiguous))
  if (options.lowercase) sets.push(filterAmbiguous(LOWERCASE, options.excludeAmbiguous))
  if (options.numbers) sets.push(filterAmbiguous(NUMBERS, options.excludeAmbiguous))
  if (options.symbols) sets.push(filterAmbiguous(SYMBOLS, options.excludeAmbiguous))
  return sets.filter((set) => set.length > 0)
}

/**
 * Generates a password with a cryptographically secure random source.
 * Every enabled character class is guaranteed to appear at least once.
 * Never uses Math.random().
 */
export function generatePassword(
  input: Partial<PasswordGeneratorOptions> = {},
  randomBytes: RandomBytes = defaultRandomBytes
): string {
  const options = passwordGeneratorOptionsSchema.parse({ ...DEFAULT_PASSWORD_OPTIONS, ...input })
  const sets = buildCharacterSets(options)
  if (sets.length === 0) throw new Error('At least one character class must be enabled')
  if (options.length < sets.length) {
    throw new Error('Password length is too short for the selected character classes')
  }

  const all = sets.join('')
  const chars: string[] = []
  for (const set of sets) chars.push(set[secureRandomInt(set.length, randomBytes)])
  while (chars.length < options.length) chars.push(all[secureRandomInt(all.length, randomBytes)])

  // Fisher-Yates shuffle so the guaranteed characters are not always at the start.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1, randomBytes)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

/** Rough entropy estimate in bits, for the strength indicator. */
export function estimateEntropyBits(options: PasswordGeneratorOptions): number {
  const alphabetSize = buildCharacterSets(options).join('').length
  if (alphabetSize === 0) return 0
  return Math.round(options.length * Math.log2(alphabetSize))
}
