import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SettingsService } from '@main/services/settings/settings-service'
import { DEFAULT_SETTINGS, rendererSettingsPatchSchema } from '@shared/schemas/settings'

let directory: string
let filePath: string

beforeEach(async () => {
  directory = await fs.mkdtemp(join(tmpdir(), 'notely-settings-'))
  filePath = join(directory, 'settings', 'settings.json')
})

afterEach(async () => {
  await fs.rm(directory, { recursive: true, force: true })
})

describe('SettingsService', () => {
  it('creates defaults when no file exists', async () => {
    const service = new SettingsService(filePath)
    const settings = await service.load()
    expect(settings).toEqual(DEFAULT_SETTINGS)
    const raw = JSON.parse(await fs.readFile(filePath, 'utf8'))
    expect(raw.appearance.theme).toBe('system')
  })

  it('persists updates atomically and reloads them (theme persistence)', async () => {
    const service = new SettingsService(filePath)
    await service.load()
    await service.update({ appearance: { theme: 'dark', fontSize: 'large' } })
    await service.flush()

    const entries = await fs.readdir(join(directory, 'settings'))
    expect(entries).toEqual(['settings.json'])

    const reloaded = new SettingsService(filePath)
    const settings = await reloaded.load()
    expect(settings.appearance.theme).toBe('dark')
    expect(settings.appearance.fontSize).toBe('large')
    expect(settings.editor).toEqual(DEFAULT_SETTINGS.editor)
  })

  it('shows the first-run tour only to new installs', async () => {
    const fresh = await new SettingsService(filePath).load()
    expect(fresh.general.tourCompleted).toBe(false)
    expect(fresh.general.timerNotifications).toBe(true)

    // A settings file from before the tour existed (no tourCompleted) is an existing install.
    await fs.writeFile(filePath, JSON.stringify({ general: { language: 'pt-BR' } }), 'utf8')
    const upgraded = await new SettingsService(filePath).load()
    expect(upgraded.general.tourCompleted).toBe(true)
    expect(upgraded.general.language).toBe('pt-BR')
    const raw = JSON.parse(await fs.readFile(filePath, 'utf8'))
    expect(raw.general.tourCompleted).toBe(true)

    // Once the flag is stored, it is kept as it is.
    await fs.writeFile(filePath, JSON.stringify({ general: { tourCompleted: false } }), 'utf8')
    const pending = await new SettingsService(filePath).load()
    expect(pending.general.tourCompleted).toBe(false)
  })

  it('notifies subscribers with previous and next values', async () => {
    const service = new SettingsService(filePath)
    await service.load()
    const calls: string[] = []
    service.subscribe((next, previous) =>
      calls.push(`${previous.appearance.theme}->${next.appearance.theme}`)
    )
    await service.update({ appearance: { theme: 'light' } })
    expect(calls).toEqual(['system->light'])
  })

  it('quarantines a corrupted file and falls back to defaults', async () => {
    await fs.mkdir(join(directory, 'settings'), { recursive: true })
    await fs.writeFile(filePath, '{ not json', 'utf8')
    const service = new SettingsService(filePath)
    const settings = await service.load()
    expect(settings).toEqual(DEFAULT_SETTINGS)
    const entries = await fs.readdir(join(directory, 'settings'))
    expect(entries.some((entry) => entry.startsWith('settings.json.corrupt-'))).toBe(true)
    expect(entries).toContain('settings.json')
  })

  it('keeps valid sections when part of the file is invalid', async () => {
    await fs.mkdir(join(directory, 'settings'), { recursive: true })
    await fs.writeFile(
      filePath,
      JSON.stringify({ version: 1, appearance: { theme: 'dark' }, editor: { fontSize: 'huge' } }),
      'utf8'
    )
    const service = new SettingsService(filePath)
    const settings = await service.load()
    expect(settings.appearance.theme).toBe('dark')
    expect(settings.editor.fontSize).toBe(DEFAULT_SETTINGS.editor.fontSize)
  })

  it('a patch parsed at the IPC boundary changes only the fields it names', async () => {
    // Regression: Zod 4 keeps `.default()` inside `.partial()`, so collapsing the sidebar used to
    // reset the theme to "system".
    const patch = rendererSettingsPatchSchema.parse({ appearance: { sidebarCollapsed: true } })
    expect(patch).toEqual({ appearance: { sidebarCollapsed: true } })

    const service = new SettingsService(filePath)
    await service.load()
    await service.update({ appearance: { theme: 'light', density: 'compact' } })
    const settings = await service.update(patch)
    expect(settings.appearance).toMatchObject({
      theme: 'light',
      density: 'compact',
      sidebarCollapsed: true
    })
  })

  it('rejects invalid patches', async () => {
    const service = new SettingsService(filePath)
    await service.load()
    await expect(
      service.update({ appearance: { theme: 'neon' as unknown as 'dark' } })
    ).rejects.toThrow()
  })

  it('reset restores defaults but keeps window geometry', async () => {
    const service = new SettingsService(filePath)
    await service.load()
    await service.update({
      appearance: { theme: 'dark' },
      window: { bounds: { width: 1000, height: 700, isMaximized: true } }
    })
    const settings = await service.reset()
    expect(settings.appearance.theme).toBe('system')
    expect(settings.window.bounds.width).toBe(1000)
  })
})
