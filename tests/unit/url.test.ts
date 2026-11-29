import { describe, expect, it } from 'vitest'
import { displayHost, isAllowedExternalUrl, normalizeWebUrl } from '@shared/utils/url'

describe('isAllowedExternalUrl', () => {
  it('allows http, https and mailto', () => {
    expect(isAllowedExternalUrl('https://example.com/path?q=1')).toBe(true)
    expect(isAllowedExternalUrl('http://localhost:3000')).toBe(true)
    expect(isAllowedExternalUrl('mailto:someone@example.com')).toBe(true)
  })

  it('rejects dangerous or malformed schemes', () => {
    expect(isAllowedExternalUrl('file:///C:/Windows/System32/cmd.exe')).toBe(false)
    expect(isAllowedExternalUrl('javascript:alert(1)')).toBe(false)
    expect(isAllowedExternalUrl('data:text/html,<script>alert(1)</script>')).toBe(false)
    expect(isAllowedExternalUrl('ms-settings:display')).toBe(false)
    expect(isAllowedExternalUrl('not a url')).toBe(false)
    expect(isAllowedExternalUrl('')).toBe(false)
    expect(isAllowedExternalUrl('https://')).toBe(false)
    expect(isAllowedExternalUrl(`https://example.com/${'a'.repeat(3000)}`)).toBe(false)
  })
})

describe('normalizeWebUrl', () => {
  it('adds https when the scheme is missing', () => {
    expect(normalizeWebUrl('example.com')).toBe('https://example.com/')
    expect(normalizeWebUrl('  example.com/docs ')).toBe('https://example.com/docs')
  })
  it('keeps http and rejects other schemes', () => {
    expect(normalizeWebUrl('http://example.com')).toBe('http://example.com/')
    expect(normalizeWebUrl('ftp://example.com')).toBeNull()
    expect(normalizeWebUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeWebUrl('')).toBeNull()
  })
})

describe('displayHost', () => {
  it('strips www and keeps the host', () => {
    expect(displayHost('https://www.example.com/x')).toBe('example.com')
    expect(displayHost('nonsense')).toBe('nonsense')
  })
})
