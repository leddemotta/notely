import { describe, expect, it, vi } from 'vitest'
import {
  UpdateService,
  plainReleaseNotes,
  type UpdateInfoLike,
  type Updater
} from '@main/services/updates/update-service'

type Handler = (...args: never[]) => void

class FakeUpdater implements Updater {
  autoDownload = true
  autoInstallOnAppQuit = false
  handlers = new Map<string, Handler>()
  installed: Array<[boolean | undefined, boolean | undefined]> = []
  nextCheck: () => Promise<unknown> = async () => undefined

  on(event: string, listener: Handler) {
    this.handlers.set(event, listener)
    return this
  }
  emit(event: string, payload?: unknown) {
    ;(this.handlers.get(event) as ((value: unknown) => void) | undefined)?.(payload)
  }
  checkForUpdates() {
    return this.nextCheck()
  }
  async downloadUpdate() {
    this.emit('download-progress', { percent: 42.4 })
    this.emit('update-downloaded', { version: '1.2.0' })
  }
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean) {
    this.installed.push([isSilent, isForceRunAfter])
  }
}

describe('update service', () => {
  it('is unsupported without an updater (development build)', async () => {
    const service = new UpdateService({
      updater: null,
      currentVersion: '1.1.0',
      autoCheckEnabled: () => true
    })
    expect(service.current.status).toBe('unsupported')
    expect((await service.check()).status).toBe('unsupported')
  })

  it('never downloads on its own and walks through check, download and install', async () => {
    const updater = new FakeUpdater()
    const beforeInstall = vi.fn()
    const service = new UpdateService({
      updater,
      currentVersion: '1.1.0',
      autoCheckEnabled: () => true,
      beforeInstall,
      now: () => 1000
    })
    expect(updater.autoDownload).toBe(false)
    expect(updater.autoInstallOnAppQuit).toBe(true)
    const states: string[] = []
    service.subscribe((state) => states.push(state.status))

    const info: UpdateInfoLike = {
      version: '1.2.0',
      releaseNotes: '<h2>What&#39;s new</h2><ul><li>Faster search</li><li>Fixes</li></ul>',
      releaseDate: '2026-12-01T00:00:00Z'
    }
    updater.nextCheck = async () => updater.emit('update-available', info)
    const checked = await service.check()
    expect(checked).toMatchObject({
      status: 'available',
      availableVersion: '1.2.0',
      lastCheckedAt: 1000
    })
    expect(checked.releaseNotes).toContain("What's new")
    expect(checked.releaseNotes).toContain('• Faster search')
    expect(checked.releaseNotes).not.toContain('<')

    service.install()
    expect(updater.installed).toHaveLength(0)

    const downloaded = await service.download()
    expect(downloaded).toMatchObject({ status: 'downloaded', progress: 100 })
    expect(states).toContain('downloading')

    service.install()
    expect(beforeInstall).toHaveBeenCalledOnce()
    expect(updater.installed).toEqual([[false, true]])
  })

  it('reports up-to-date and errors without leaking local paths', async () => {
    const updater = new FakeUpdater()
    const service = new UpdateService({
      updater,
      currentVersion: '1.1.0',
      autoCheckEnabled: () => true
    })
    updater.nextCheck = async () => updater.emit('update-not-available', { version: '1.1.0' })
    expect((await service.check()).status).toBe('not-available')

    updater.nextCheck = async () => {
      throw new Error('net::ERR_INTERNET_DISCONNECTED at C:\\Users\\someone\\AppData\\x.yml\nstack')
    }
    const failed = await service.check()
    expect(failed.status).toBe('error')
    expect(failed.error).toContain('<path>')
    expect(failed.error).not.toContain('someone')
    expect(failed.error).not.toContain('stack')
  })

  it('shares concurrent checks and respects the automatic-check setting', async () => {
    vi.useFakeTimers()
    try {
      const updater = new FakeUpdater()
      let calls = 0
      updater.nextCheck = async () => {
        calls += 1
      }
      let enabled = false
      const service = new UpdateService({
        updater,
        currentVersion: '1.1.0',
        autoCheckEnabled: () => enabled
      })
      await Promise.all([service.check(), service.check()])
      expect(calls).toBe(1)

      service.startAutoCheck(1000, 5000)
      await vi.advanceTimersByTimeAsync(1500)
      expect(calls).toBe(1)
      enabled = true
      await vi.advanceTimersByTimeAsync(5000)
      expect(calls).toBe(2)
      service.stopAutoCheck()
    } finally {
      vi.useRealTimers()
    }
  })

  it('converts release notes to plain text', () => {
    expect(plainReleaseNotes(null)).toBeNull()
    expect(plainReleaseNotes([{ note: '<p>A &amp; B</p>' }, { note: null }])).toBe('A & B')
    expect(plainReleaseNotes('<script>alert(1)</script>ok')).toBe('alert(1)ok')
  })
})
