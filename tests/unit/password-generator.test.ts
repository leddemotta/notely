import { describe, expect, it } from 'vitest'
import {
  buildCharacterSets,
  estimateEntropyBits,
  generatePassword,
  DEFAULT_PASSWORD_OPTIONS
} from '@shared/utils/password-generator'

describe('generatePassword', () => {
  it('produces the requested length with every enabled class present', () => {
    for (let i = 0; i < 50; i++) {
      const password = generatePassword({ length: 16 })
      expect(password).toHaveLength(16)
      expect(password).toMatch(/[A-Z]/)
      expect(password).toMatch(/[a-z]/)
      expect(password).toMatch(/[0-9]/)
      expect(password).toMatch(/[^A-Za-z0-9]/)
    }
  })

  it('respects disabled classes', () => {
    const password = generatePassword({ length: 32, symbols: false, uppercase: false })
    expect(password).toMatch(/^[a-z0-9]+$/)
  })

  it('excludes ambiguous characters when asked', () => {
    const password = generatePassword({ length: 128, excludeAmbiguous: true })
    expect(password).not.toMatch(/[Il1O0o|]/)
  })

  it('throws when no class is enabled or the length is too short', () => {
    expect(() =>
      generatePassword({ uppercase: false, lowercase: false, numbers: false, symbols: false })
    ).toThrow()
    expect(() => generatePassword({ length: 4 })).toThrow()
  })

  it('uses the injected random source without modulo bias loop issues', () => {
    // Deterministic source: always returns zeros -> always picks index 0 of each set.
    const zeros = (length: number) => new Uint8Array(length)
    const password = generatePassword({ length: 8, symbols: false }, zeros)
    expect(password).toHaveLength(8)
    expect(new Set(password).size).toBeLessThanOrEqual(3)
  })

  it('never relies on Math.random', () => {
    const original = Math.random
    Math.random = () => {
      throw new Error('Math.random must not be used')
    }
    try {
      expect(generatePassword({ length: 24 })).toHaveLength(24)
    } finally {
      Math.random = original
    }
  })

  it('estimates entropy from the alphabet size', () => {
    expect(buildCharacterSets(DEFAULT_PASSWORD_OPTIONS).join('').length).toBeGreaterThan(80)
    expect(estimateEntropyBits({ ...DEFAULT_PASSWORD_OPTIONS, length: 20 })).toBeGreaterThan(120)
    expect(
      estimateEntropyBits({
        ...DEFAULT_PASSWORD_OPTIONS,
        uppercase: false,
        lowercase: false,
        numbers: false,
        symbols: false
      })
    ).toBe(0)
  })
})
