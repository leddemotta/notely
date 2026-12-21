import { create } from 'zustand'
import { nextEditorZoom, type EditorZoomAction } from '@shared/utils/editor-zoom'
import { useSettingsStore } from '@/stores/settings-store'

/** Turning the wheel changes the zoom many times in a row; only the last value is saved. */
const SAVE_DELAY_MS = 400

/**
 * The zoom on screen while it is not saved yet (null: the saved one is current). It is kept apart
 * from the settings so a late answer to an earlier save cannot make the text jump back.
 */
const useUnsavedZoom = create<{ zoom: number | null }>(() => ({ zoom: null }))
let saveTimer: ReturnType<typeof setTimeout> | null = null

/** Current zoom of the note editor, in percent; the same for every note. */
export function useEditorZoom(): number {
  const saved = useSettingsStore((state) => state.settings.editor.zoom)
  return useUnsavedZoom((state) => state.zoom) ?? saved
}

/** Applies a zoom action right away and saves the result shortly after. */
export function changeEditorZoom(
  action: EditorZoomAction,
  onSaveError: (error: unknown) => void
): void {
  const { settings, update } = useSettingsStore.getState()
  const current = useUnsavedZoom.getState().zoom ?? settings.editor.zoom
  const zoom = nextEditorZoom(current, action)
  if (zoom === current) return
  useUnsavedZoom.setState({ zoom })
  if (saveTimer !== null) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    void update({ editor: { zoom } })
      .catch(onSaveError)
      .finally(() => {
        if (useUnsavedZoom.getState().zoom === zoom) useUnsavedZoom.setState({ zoom: null })
      })
  }, SAVE_DELAY_MS)
}
