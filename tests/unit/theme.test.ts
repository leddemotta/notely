import { describe, expect, it } from 'vitest'
import { resolveTheme, THEME_FRAME_COLORS } from '@shared/utils/theme'
import {
  applySettingsPatch,
  DEFAULT_SETTINGS,
  settingsSchema,
  themeModeSchema
} from '@shared/schemas/settings'

describe('resolveTheme', () => {
  it('follows the system preference only in system mode', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
    expect(resolveTheme('light', true)).toBe('light')
  })

  it('has frame colors for both resolved themes', () => {
    expect(THEME_FRAME_COLORS.light.background).toMatch(/^#[0-9a-f]{6}$/)
    expect(THEME_FRAME_COLORS.dark.background).toMatch(/^#[0-9a-f]{6}$/)
  })
})

describe('settings schema', () => {
  it('defaults to system theme', () => {
    expect(DEFAULT_SETTINGS.appearance.theme).toBe('system')
    expect(themeModeSchema.safeParse('neon').success).toBe(false)
  })

  it('fills missing fields with defaults', () => {
    const parsed = settingsSchema.parse({ appearance: { theme: 'dark' } })
    expect(parsed.appearance.theme).toBe('dark')
    expect(parsed.appearance.fontSize).toBe('default')
    expect(parsed.editor.autosaveIntervalMs).toBe(1500)
  })

  it('applies partial patches section by section', () => {
    const next = applySettingsPatch(DEFAULT_SETTINGS, { editor: { fontSize: 18 } })
    expect(next.editor.fontSize).toBe(18)
    expect(next.editor.lineHeight).toBe(DEFAULT_SETTINGS.editor.lineHeight)
    expect(next.appearance).toEqual(DEFAULT_SETTINGS.appearance)
    expect(() => applySettingsPatch(DEFAULT_SETTINGS, { editor: { fontSize: 2 } })).toThrow()
  })
})
