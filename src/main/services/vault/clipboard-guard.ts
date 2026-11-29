/** Minimal clipboard surface (Electron `clipboard` in production, a fake in tests). */
export interface ClipboardAccess {
  writeText(text: string): Promise<void>
  readText(): Promise<string>
  clear(): void
}

/**
 * Writes sensitive text to the clipboard and clears it after a timeout, but only if the clipboard
 * still holds exactly what was copied (newer user content is never overwritten).
 */
export class ClipboardGuard {
  private pending: { value: string; timer: NodeJS.Timeout } | null = null

  constructor(private readonly clipboard: ClipboardAccess) {}

  async write(value: string, clearAfterMs: number): Promise<void> {
    this.cancelTimer()
    await this.clipboard.writeText(value)
    const timer = setTimeout(() => void this.clearIfUnchanged(), clearAfterMs)
    timer.unref?.()
    this.pending = { value, timer }
  }

  async clearIfUnchanged(): Promise<boolean> {
    const pending = this.pending
    this.cancelTimer()
    if (!pending) return false
    if ((await this.clipboard.readText()) === pending.value) {
      this.clipboard.clear()
      return true
    }
    return false
  }

  /** Called on lock: clears the clipboard if it still holds a copied secret. */
  clearNow(): Promise<boolean> {
    return this.clearIfUnchanged().catch(() => false)
  }

  dispose(): void {
    this.cancelTimer()
  }

  private cancelTimer(): void {
    if (this.pending) clearTimeout(this.pending.timer)
    this.pending = null
  }
}
