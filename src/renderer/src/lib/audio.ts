export function canRecordAudio(): boolean {
  return (
    typeof AudioContext !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'
  )
}

/** `MM:SS` for recording timers. */
export function formatElapsed(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

/** Appends dictated text to what is already typed, with exactly one separating space. */
export function appendTranscript(current: string, addition: string): string {
  const extra = addition.trim()
  if (extra.length === 0) return current
  if (current.trim().length === 0) return extra
  return /\s$/.test(current) ? `${current}${extra}` : `${current} ${extra}`
}
