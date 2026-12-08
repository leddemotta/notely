import { describe, expect, it } from 'vitest'
import { extractCredential, redactSecret } from '@/lib/credential-extract'

// Fictional values only: none of these keys or accounts exist.
const FAKE_KEY = 'sk-test-4f9aQ2zT7bX1cV8nM3kL6pR0'

describe('extractCredential', () => {
  it('finds a well-known API key and names the entry from the rest of the line', () => {
    const result = extractCredential(`Example AI staging ${FAKE_KEY}`)
    expect(result).toMatchObject({
      kind: 'api_key',
      secret: FAKE_KEY,
      name: 'Example AI staging'
    })
  })

  it('reads labelled lines (key, login, password, url) in English and Portuguese', () => {
    const result = extractCredential(
      [
        'Painel do cliente fictício',
        'url: https://painel.example.test/login',
        'usuário: maria.teste',
        'senha: C0rr3ct-Horse!'
      ].join('\n')
    )
    expect(result).toEqual({
      kind: 'password',
      name: 'Painel do cliente fictício',
      secret: 'C0rr3ct-Horse!',
      loginIdentifier: 'maria.teste',
      websiteUrl: 'https://painel.example.test/login'
    })
  })

  it('treats a "token:" label as an API key and an e-mail as the login', () => {
    const result = extractCredential('Deploy bot dev@example.test\ntoken = abc123DEF456ghi789')
    expect(result.kind).toBe('api_key')
    expect(result.secret).toBe('abc123DEF456ghi789')
    expect(result.loginIdentifier).toBe('dev@example.test')
    expect(result.name).toBe('Deploy bot')
  })

  it('prefers the selected text as the secret', () => {
    const result = extractCredential(`Two keys ${FAKE_KEY} and other-secret-value`, 'other-secret')
    expect(result.secret).toBe('other-secret')
  })

  it('leaves the secret empty when nothing looks like one and names it after the website', () => {
    const result = extractCredential('https://www.example.test')
    expect(result.secret).toBe('')
    expect(result.name).toBe('example.test')
  })

  it('does not take ordinary words or URLs for keys', () => {
    expect(extractCredential('Remember to renew the certificate tomorrow').secret).toBe('')
    expect(extractCredential('See https://docs.example.test/a/very/long/path').secret).toBe('')
  })
})

describe('redactSecret', () => {
  it('replaces every copy of the secret with the marker', () => {
    expect(redactSecret(`a ${FAKE_KEY} b ${FAKE_KEY}`, FAKE_KEY, '[vault]')).toBe(
      'a [vault] b [vault]'
    )
  })

  it('keeps the text when the secret is empty or missing', () => {
    expect(redactSecret('plain text', '', '[vault]')).toBe('plain text')
    expect(redactSecret('plain text', 'nope', '[vault]')).toBe('plain text')
  })
})
