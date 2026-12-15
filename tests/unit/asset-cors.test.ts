import { describe, expect, it } from 'vitest'
import {
  assetCorsHeaders,
  assetPreflightHeaders,
  isTrustedAssetOrigin
} from '../../src/main/security/asset-cors'

describe('asset protocol CORS', () => {
  it('trusts only the app renderer origins', () => {
    for (const origin of ['null', 'file://', 'http://localhost:5173', 'http://127.0.0.1:5173']) {
      expect(isTrustedAssetOrigin(origin)).toBe(true)
    }
    for (const origin of [
      null,
      'https://example.com',
      'http://localhost.example.com',
      'http://localhost:5173.evil.test',
      'https://localhost:5173',
      'file://host'
    ]) {
      expect(isTrustedAssetOrigin(origin)).toBe(false)
    }
  })

  it('echoes a trusted origin and exposes the range headers', () => {
    expect(assetCorsHeaders('file://')).toEqual({
      'Access-Control-Allow-Origin': 'file://',
      'Access-Control-Expose-Headers': 'Accept-Ranges, Content-Range, Content-Length',
      Vary: 'Origin'
    })
    expect(assetCorsHeaders('https://example.com')).toEqual({})
  })

  it('answers preflights only for trusted origins', () => {
    expect(assetPreflightHeaders('null')).toMatchObject({
      'Access-Control-Allow-Origin': 'null',
      'Access-Control-Allow-Headers': 'Range'
    })
    expect(assetPreflightHeaders('https://example.com')).toBeNull()
  })
})
