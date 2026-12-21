import { describe, expect, it } from 'vitest'
import { editorZoomAction, nextEditorZoom } from '@shared/utils/editor-zoom'
import { applySettingsPatch, DEFAULT_SETTINGS, settingsSchema } from '@shared/schemas/settings'

const press = (key: string, modifiers: { ctrlKey?: boolean; altKey?: boolean } = {}) => ({
  key,
  ctrlKey: modifiers.ctrlKey ?? true,
  metaKey: false,
  altKey: modifiers.altKey ?? false
})

describe('editor zoom', () => {
  it('moves in steps of 10% and stops at the limits', () => {
    expect(nextEditorZoom(100, 'in')).toBe(110)
    expect(nextEditorZoom(100, 'out')).toBe(90)
    expect(nextEditorZoom(200, 'in')).toBe(200)
    expect(nextEditorZoom(50, 'out')).toBe(50)
    expect(nextEditorZoom(170, 'reset')).toBe(100)
  })

  it('goes to the nearest step from a value between two', () => {
    expect(nextEditorZoom(105, 'in')).toBe(110)
    expect(nextEditorZoom(105, 'out')).toBe(100)
  })

  it('reads the zoom keys, with Ctrl only', () => {
    expect(editorZoomAction(press('+'))).toBe('in')
    expect(editorZoomAction(press('='))).toBe('in')
    expect(editorZoomAction(press('-'))).toBe('out')
    expect(editorZoomAction(press('0'))).toBe('reset')
    expect(editorZoomAction(press('+', { ctrlKey: false }))).toBeNull()
    // AltGr types a character on many layouts.
    expect(editorZoomAction(press('=', { altKey: true }))).toBeNull()
    expect(editorZoomAction(press('s'))).toBeNull()
  })

  it('is a setting that old files get at 100% and that rejects values out of range', () => {
    expect(settingsSchema.parse({ editor: { fontSize: 18 } }).editor.zoom).toBe(100)
    const zoomed = applySettingsPatch(DEFAULT_SETTINGS, { editor: { zoom: 130 } })
    expect(zoomed.editor).toEqual({ ...DEFAULT_SETTINGS.editor, zoom: 130 })
    expect(settingsSchema.safeParse({ editor: { zoom: 500 } }).success).toBe(false)
  })
})
