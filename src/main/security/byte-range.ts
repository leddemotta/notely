/** HTTP byte ranges for the asset protocol (kept free of Electron imports for unit tests). */

/** `bytes=start-end` (one range only; suffix ranges included), or null when absent/invalid. */
export function parseByteRange(
  header: string | null,
  size: number
): { start: number; end: number } | null {
  if (!header || size === 0) return null
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match || (match[1] === '' && match[2] === '')) return null
  let start: number
  let end: number
  if (match[1] === '') {
    start = Math.max(0, size - Number(match[2]))
    end = size - 1
  } else {
    start = Number(match[1])
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1)
  }
  if (!Number.isSafeInteger(start) || start > end || start >= size) return null
  return { start, end }
}
