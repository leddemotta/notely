/**
 * Reads a quick note and guesses what to put in a new vault entry: the secret (an API key, token
 * or password), the login, the website and a name. Pure and local: nothing leaves the renderer.
 */

export type CredentialKind = 'api_key' | 'password'

export interface ExtractedCredential {
  kind: CredentialKind
  name: string
  secret: string
  loginIdentifier: string
  websiteUrl: string
}

const URL_RE = /^https?:\/\/[^\s]+$/i
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
/** Prefixes of well-known API keys and tokens. */
const KNOWN_KEY_RE =
  /^(sk-|sk_|pk_|rk_|ghp_|gho_|ghs_|ghu_|github_pat_|glpat-|xox[abprs]-|AKIA|ASIA|AIza|ya29\.|eyJ|SG\.|key-|npm_|hf_|re_|whsec_)/
/** `label: value` or `label = value` at the start of a line. */
const LABELLED_RE = /^\s*([^:=\n]{1,40}?)\s*[:=]\s*(\S.*?)\s*$/
const PASSWORD_LABEL_RE = /\b(senha|password|passwd|pass|pwd)\b/i
const SECRET_LABEL_RE = /\b(api[\s_-]?key|apikey|key|token|secret|chave|client[\s_-]?secret)\b/i
const LOGIN_LABEL_RE = /\b(login|user|username|usu[aá]rio|e-?mail|conta|account)\b/i
const URL_LABEL_RE = /\b(url|site|website|endpoint|host)\b/i
const TRIM_PUNCTUATION_RE = /^[\s"'`([{<]+|[\s"'`)\]}>,;.]+$/g

const cleanToken = (token: string) => token.replace(TRIM_PUNCTUATION_RE, '')

const charClasses = (value: string) =>
  [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((pattern) => pattern.test(value)).length

/** A whitespace-free token that looks like a generated key rather than a word. */
function looksLikeKey(token: string): boolean {
  if (token.length < 12 || URL_RE.test(token) || EMAIL_RE.test(token)) return false
  if (KNOWN_KEY_RE.test(token)) return true
  const classes = charClasses(token)
  return (token.length >= 20 && classes >= 2 && /[0-9]/.test(token)) || classes >= 3
}

export function extractCredential(text: string, selection = ''): ExtractedCredential {
  let secret = ''
  let kind: CredentialKind | null = null
  let loginIdentifier = ''
  let websiteUrl = ''
  const labelledLines = new Set<number>()
  const lines = text.split(/\r?\n/)

  lines.forEach((line, index) => {
    const match = LABELLED_RE.exec(line)
    if (!match) return
    const [, label, rawValue] = match
    // "https://…" is a URL, not a "https" label.
    if (rawValue.startsWith('//')) return
    const value = cleanToken(rawValue)
    if (!value) return
    if (PASSWORD_LABEL_RE.test(label) && !secret) {
      secret = value
      kind = 'password'
    } else if (SECRET_LABEL_RE.test(label) && !secret) {
      secret = value
      kind = 'api_key'
    } else if (LOGIN_LABEL_RE.test(label) && !loginIdentifier) {
      loginIdentifier = value
    } else if (URL_LABEL_RE.test(label) && !websiteUrl) {
      websiteUrl = value
    } else {
      return
    }
    labelledLines.add(index)
  })

  const tokens = text.split(/\s+/).map(cleanToken).filter(Boolean)
  if (!websiteUrl) websiteUrl = tokens.find((token) => URL_RE.test(token)) ?? ''
  if (!loginIdentifier) loginIdentifier = tokens.find((token) => EMAIL_RE.test(token)) ?? ''
  if (!secret) {
    const known = tokens.find((token) => KNOWN_KEY_RE.test(token) && token.length >= 12)
    const candidates = tokens.filter(looksLikeKey).sort((a, b) => b.length - a.length)
    secret = known ?? candidates[0] ?? ''
    if (secret) kind = 'api_key'
  }

  const chosen = selection.trim()
  if (chosen) secret = chosen

  if (!kind) kind = loginIdentifier ? 'password' : 'api_key'

  return {
    kind,
    name: deriveName(lines, labelledLines, [secret, loginIdentifier, websiteUrl], websiteUrl),
    secret,
    loginIdentifier,
    websiteUrl
  }
}

/** First line that still says something once the secret, login, URL and labels are removed. */
function deriveName(
  lines: string[],
  labelledLines: Set<number>,
  remove: string[],
  websiteUrl: string
): string {
  for (const [index, line] of lines.entries()) {
    if (labelledLines.has(index)) continue
    let rest = line
    for (const value of remove) if (value) rest = rest.split(value).join(' ')
    rest = rest
      .replace(/https?:\/\/[^\s]+/gi, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[\s\-–—:|/=]+|[\s\-–—:|/=]+$/g, '')
      .trim()
    if (rest.length > 0) return rest.slice(0, 80).trim()
  }
  if (websiteUrl) {
    try {
      return new URL(websiteUrl).hostname.replace(/^www\./, '')
    } catch {
      return ''
    }
  }
  return ''
}

/** Replaces every copy of `secret` in `content` with `marker`; unchanged when it is not there. */
export function redactSecret(content: string, secret: string, marker: string): string {
  if (!secret || !content.includes(secret)) return content
  return content.split(secret).join(marker)
}
