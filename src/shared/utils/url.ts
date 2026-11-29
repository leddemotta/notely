const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])

/**
 * Returns true when the URL may be handed to the operating system's default browser.
 * Only web and mailto links are allowed; file:, javascript:, data: and custom schemes are rejected.
 */
export function isAllowedExternalUrl(value: string): boolean {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2048) return false
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    return false
  }
  if (!ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol)) return false
  if (parsed.protocol !== 'mailto:' && parsed.hostname.length === 0) return false
  return true
}

/** Normalizes user input such as `example.com` into `https://example.com`. Returns null when invalid. */
export function normalizeWebUrl(input: string): string | null {
  const trimmed = input.trim()
  if (trimmed.length === 0) return null
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    const url = new URL(candidate)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (url.hostname.length === 0) return null
    return url.toString()
  } catch {
    return null
  }
}

/** Extracts a readable host name (without `www.`) for display purposes. */
export function displayHost(value: string): string {
  try {
    return new URL(value).hostname.replace(/^www\./, '')
  } catch {
    return value
  }
}
