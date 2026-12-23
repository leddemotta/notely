import { mediaPreviewKind } from './media'

/**
 * Videos in notes are written with the image syntax, `![title](target)`, alone on a line. The
 * editor shows a player when the target is a playable video file (copied into the project's
 * `assets/`, or a `file:` URL inside a linked media folder) or a YouTube / Vimeo link. Other
 * Markdown editors still show it as an image link, so the note stays readable everywhere.
 */

export type WebVideoProvider = 'youtube' | 'vimeo'

export interface WebVideo {
  provider: WebVideoProvider
  id: string
  /** Privacy-enhanced player (`youtube-nocookie`, Vimeo with Do Not Track). */
  embedUrl: string
  /** The page on the provider's site, opened in the browser. */
  watchUrl: string
}

/** The only hosts a note may load a player from (also listed in the renderer CSP `frame-src`). */
export const WEB_VIDEO_EMBED_ORIGINS = [
  'https://www.youtube-nocookie.com',
  'https://player.vimeo.com'
] as const

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/
const VIMEO_ID = /^\d{6,12}$/
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com'
])
const VIMEO_HOSTS = new Set(['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'])

/** Seconds from `t=90`, `t=1m30s` or `start=90`; null when absent or unreadable. */
function startSeconds(url: URL): number | null {
  const raw = url.searchParams.get('t') ?? url.searchParams.get('start')
  if (!raw) return null
  if (/^\d+$/.test(raw)) return Number(raw)
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(raw)
  if (!match || !match[0]) return null
  return Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0)
}

function youtube(id: string, start: number | null): WebVideo {
  const query = start ? `?start=${start}` : ''
  return {
    provider: 'youtube',
    id,
    embedUrl: `https://www.youtube-nocookie.com/embed/${id}${query}`,
    watchUrl: `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ''}`
  }
}

function vimeo(id: string): WebVideo {
  return {
    provider: 'vimeo',
    id,
    embedUrl: `https://player.vimeo.com/video/${id}?dnt=1`,
    watchUrl: `https://vimeo.com/${id}`
  }
}

/** Recognises YouTube and Vimeo links (watch, short, embed and share forms); null otherwise. */
export function parseWebVideo(value: string): WebVideo | null {
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  const host = url.hostname.toLowerCase()
  const segments = url.pathname.split('/').filter(Boolean)

  if (host === 'youtu.be') {
    const id = segments[0] ?? ''
    return YOUTUBE_ID.test(id) ? youtube(id, startSeconds(url)) : null
  }
  if (YOUTUBE_HOSTS.has(host)) {
    const id =
      segments[0] === 'watch'
        ? (url.searchParams.get('v') ?? '')
        : ['embed', 'shorts', 'live', 'v'].includes(segments[0] ?? '')
          ? (segments[1] ?? '')
          : ''
    return YOUTUBE_ID.test(id) ? youtube(id, startSeconds(url)) : null
  }
  if (VIMEO_HOSTS.has(host)) {
    const id = host === 'player.vimeo.com' ? segments[1] : segments[segments.length - 1]
    return id && VIMEO_ID.test(id) && (host !== 'player.vimeo.com' || segments[0] === 'video')
      ? vimeo(id)
      : null
  }
  return null
}

/** The path or URL without its query string and fragment. */
function pathPart(target: string): string {
  return target.split(/[?#]/)[0] ?? ''
}

/** True for a video file the editor can play (by extension: mp4, m4v, webm, mov, ogv). */
export function isVideoFile(target: string): boolean {
  if (/^(https?|data|blob):/i.test(target)) return false
  let path = pathPart(target)
  try {
    path = decodeURI(path)
  } catch {
    // Keeps the raw path.
  }
  return mediaPreviewKind(path) === 'video'
}

export type NoteVideo = { kind: 'file'; src: string } | ({ kind: 'web' } & WebVideo)

/** What a Markdown image target is as a video, or null when it is not one (a real image…). */
export function noteVideoOf(target: string): NoteVideo | null {
  const web = parseWebVideo(target)
  if (web) return { kind: 'web', ...web }
  return isVideoFile(target) ? { kind: 'file', src: target } : null
}

/** Largest video file that can be copied into a project (big screen recordings fit). */
export const MAX_NOTE_VIDEO_BYTES = 4 * 1024 * 1024 * 1024

/** Extensions offered by the "Insert video" file dialog. */
export const NOTE_VIDEO_EXTENSIONS = ['mp4', 'm4v', 'webm', 'mov', 'ogv'] as const
