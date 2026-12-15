import { describe, expect, it } from 'vitest'
import { parseByteRange } from '@main/security/byte-range'

describe('parseByteRange', () => {
  it('reads explicit, open-ended and suffix ranges', () => {
    expect(parseByteRange('bytes=0-99', 1000)).toEqual({ start: 0, end: 99 })
    expect(parseByteRange('bytes=500-', 1000)).toEqual({ start: 500, end: 999 })
    expect(parseByteRange('bytes=-200', 1000)).toEqual({ start: 800, end: 999 })
  })

  it('clamps the end to the file size', () => {
    expect(parseByteRange('bytes=900-5000', 1000)).toEqual({ start: 900, end: 999 })
    expect(parseByteRange('bytes=-5000', 1000)).toEqual({ start: 0, end: 999 })
  })

  it('rejects missing, malformed and unsatisfiable ranges', () => {
    expect(parseByteRange(null, 1000)).toBeNull()
    expect(parseByteRange('bytes=-', 1000)).toBeNull()
    expect(parseByteRange('bytes=0-1,5-6', 1000)).toBeNull()
    expect(parseByteRange('items=0-1', 1000)).toBeNull()
    expect(parseByteRange('bytes=1000-', 1000)).toBeNull()
    expect(parseByteRange('bytes=50-10', 1000)).toBeNull()
    expect(parseByteRange('bytes=0-10', 0)).toBeNull()
  })
})
