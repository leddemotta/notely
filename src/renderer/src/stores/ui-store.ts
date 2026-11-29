import { create } from 'zustand'

export type ViewMode = 'grid' | 'list'

interface UiState {
  commandPaletteOpen: boolean
  setCommandPaletteOpen: (open: boolean) => void
  toggleCommandPalette: () => void
  newProjectOpen: boolean
  setNewProjectOpen: (open: boolean) => void
  projectsView: ViewMode
  setProjectsView: (view: ViewMode) => void
  bookmarksView: ViewMode
  setBookmarksView: (view: ViewMode) => void
}

/** Transient UI state that is not persisted between sessions. */
export const useUiStore = create<UiState>((set) => ({
  commandPaletteOpen: false,
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  toggleCommandPalette: () => set((state) => ({ commandPaletteOpen: !state.commandPaletteOpen })),
  newProjectOpen: false,
  setNewProjectOpen: (open) => set({ newProjectOpen: open }),
  projectsView: 'grid',
  setProjectsView: (view) => set({ projectsView: view }),
  bookmarksView: 'grid',
  setBookmarksView: (view) => set({ bookmarksView: view })
}))
