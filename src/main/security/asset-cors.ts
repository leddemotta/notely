/**
 * CORS for `notely-asset://media/…`: pdf.js reads PDFs with fetch/XHR, which Chromium treats as
 * a cross-origin request from the renderer (`file://` in production, the Vite dev server in
 * development). Only those origins are answered; any other origin gets no CORS headers, so the
 * browser keeps the response unreadable.
 */

const TRUSTED_ORIGIN = /^(?:null|file:\/\/|http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?)$/

export function isTrustedAssetOrigin(origin: string | null): origin is string {
  return origin !== null && TRUSTED_ORIGIN.test(origin)
}

/** Headers that let the renderer read a media response (and the range headers pdf.js needs). */
export function assetCorsHeaders(origin: string | null): Record<string, string> {
  if (!isTrustedAssetOrigin(origin)) return {}
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Expose-Headers': 'Accept-Ranges, Content-Range, Content-Length',
    Vary: 'Origin'
  }
}

/** Answer to a CORS preflight (a fetch with a Range header may send one). */
export function assetPreflightHeaders(origin: string | null): Record<string, string> | null {
  if (!isTrustedAssetOrigin(origin)) return null
  return {
    ...assetCorsHeaders(origin),
    'Access-Control-Allow-Methods': 'GET, HEAD',
    'Access-Control-Allow-Headers': 'Range',
    'Access-Control-Max-Age': '600'
  }
}
