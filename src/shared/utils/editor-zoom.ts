/** Zoom of the note editor, in percent of the font size chosen in Settings › Editor. */
export const EDITOR_ZOOM = { min: 50, max: 200, step: 10, default: 100 } as const

export type EditorZoomAction = 'in' | 'out' | 'reset'

/** The zoom after an action: the next multiple of the step, kept inside the limits. */
export function nextEditorZoom(current: number, action: EditorZoomAction): number {
  if (action === 'reset') return EDITOR_ZOOM.default
  const { step, min, max } = EDITOR_ZOOM
  const next =
    action === 'in'
      ? Math.floor(current / step) * step + step
      : Math.ceil(current / step) * step - step
  return Math.min(max, Math.max(min, next))
}

/**
 * The zoom action of a key press, or null: Ctrl and + (with or without Shift, or on the numeric
 * keypad), - or 0.
 */
export function editorZoomAction(
  event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>
): EditorZoomAction | null {
  // AltGr reports Ctrl+Alt: that is a character being typed, not a shortcut.
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return null
  if (event.key === '+' || event.key === '=') return 'in'
  if (event.key === '-' || event.key === '_') return 'out'
  if (event.key === '0') return 'reset'
  return null
}
