import { create } from 'zustand'
import type { Folder, Note, NoteSearchHit } from '@shared/schemas/notes'
import { notely } from '@/lib/notely-api'
import { useProjectsStore } from '@/stores/projects-store'

export type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'conflict' | 'error'

interface NotesState {
  projectId: string | null
  folders: Folder[]
  notes: Note[]
  deletedNotes: Note[]
  loading: boolean
  error: string | null
  selectedNoteId: string | null
  expandedFolderIds: string[]
  saveStatus: SaveStatus
  lastSavedAt: number | null
  /** Notes whose file changed on disk while open (noteId -> kind). */
  externalChanges: Record<string, 'modified' | 'deleted'>
  searchQuery: string
  searchHits: NoteSearchHit[]

  loadProject: (projectId: string) => Promise<void>
  refresh: () => Promise<void>
  select: (noteId: string | null) => void
  toggleFolder: (folderId: string) => void
  /** Opens every folder of the tree, or closes them all. */
  setAllFoldersExpanded: (expanded: boolean) => void
  setSaveStatus: (status: SaveStatus) => void
  createNote: (folderId: string | null, title?: string) => Promise<Note>
  createFolder: (parentId: string | null, name: string) => Promise<Folder>
  renameFolder: (id: string, name: string) => Promise<void>
  moveFolder: (id: string, parentId: string | null) => Promise<void>
  deleteFolder: (id: string) => Promise<void>
  renameNote: (id: string, title: string) => Promise<void>
  moveNote: (id: string, folderId: string | null) => Promise<void>
  toggleNoteFlag: (id: string, flag: 'isFavorite' | 'isPinned') => Promise<void>
  duplicateNote: (id: string) => Promise<Note>
  deleteNote: (id: string) => Promise<void>
  restoreNote: (id: string) => Promise<void>
  purgeNote: (id: string) => Promise<void>
  reorderNotes: (orderedIds: string[]) => Promise<void>
  search: (query: string) => Promise<void>
  markExternalChange: (noteId: string, kind: 'modified' | 'deleted') => void
  clearExternalChange: (noteId: string) => void
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

export const useNotesStore = create<NotesState>((set, get) => ({
  projectId: null,
  folders: [],
  notes: [],
  deletedNotes: [],
  loading: false,
  error: null,
  selectedNoteId: null,
  expandedFolderIds: [],
  saveStatus: 'idle',
  lastSavedAt: null,
  externalChanges: {},
  searchQuery: '',
  searchHits: [],

  loadProject: async (projectId) => {
    const switching = get().projectId !== projectId
    set({
      projectId,
      loading: true,
      error: null,
      ...(switching
        ? { selectedNoteId: null, searchQuery: '', searchHits: [], externalChanges: {} }
        : {})
    })
    try {
      const [tree, deletedNotes] = await Promise.all([
        notely.notes.tree({ projectId }),
        notely.notes.listDeleted({ projectId })
      ])
      set({ folders: tree.folders, notes: tree.notes, deletedNotes, loading: false })
    } catch (error) {
      set({ loading: false, error: message(error) })
    }
  },

  refresh: async () => {
    const projectId = get().projectId
    if (projectId) await get().loadProject(projectId)
  },

  select: (noteId) => set({ selectedNoteId: noteId, saveStatus: 'idle' }),

  toggleFolder: (folderId) =>
    set((state) => ({
      expandedFolderIds: state.expandedFolderIds.includes(folderId)
        ? state.expandedFolderIds.filter((id) => id !== folderId)
        : [...state.expandedFolderIds, folderId]
    })),

  setAllFoldersExpanded: (expanded) =>
    set((state) => ({
      expandedFolderIds: expanded ? state.folders.map((folder) => folder.id) : []
    })),

  setSaveStatus: (status) =>
    set({ saveStatus: status, ...(status === 'saved' ? { lastSavedAt: Date.now() } : {}) }),

  createNote: async (folderId, title) => {
    const projectId = get().projectId
    if (!projectId) throw new Error('No project selected')
    const note = await notely.notes.create({
      projectId,
      folderId,
      title: title ?? 'Untitled',
      content: ''
    })
    set((state) => ({
      notes: [...state.notes, note],
      selectedNoteId: note.id,
      expandedFolderIds:
        folderId && !state.expandedFolderIds.includes(folderId)
          ? [...state.expandedFolderIds, folderId]
          : state.expandedFolderIds
    }))
    void useProjectsStore.getState().refresh(projectId)
    return note
  },

  createFolder: async (parentId, name) => {
    const projectId = get().projectId
    if (!projectId) throw new Error('No project selected')
    const folder = await notely.folders.create({ projectId, parentId, name })
    set((state) => ({
      folders: [...state.folders, folder],
      expandedFolderIds:
        parentId && !state.expandedFolderIds.includes(parentId)
          ? [...state.expandedFolderIds, parentId, folder.id]
          : [...state.expandedFolderIds, folder.id]
    }))
    void useProjectsStore.getState().refresh(projectId)
    return folder
  },

  renameFolder: async (id, name) => {
    await notely.folders.rename({ id, name })
    await get().refresh()
  },

  moveFolder: async (id, parentId) => {
    await notely.folders.move({ id, parentId })
    if (parentId) {
      set((state) => ({
        expandedFolderIds: state.expandedFolderIds.includes(parentId)
          ? state.expandedFolderIds
          : [...state.expandedFolderIds, parentId]
      }))
    }
    await get().refresh()
  },

  deleteFolder: async (id) => {
    await notely.folders.delete({ id })
    const selected = get().selectedNoteId
    const removedNotes = get().notes.filter((note) =>
      get().folders.some((f) => f.id === note.folderId && isInSubtree(get().folders, id, f.id))
    )
    if (selected && removedNotes.some((note) => note.id === selected)) set({ selectedNoteId: null })
    await get().refresh()
    const projectId = get().projectId
    if (projectId) void useProjectsStore.getState().refresh(projectId)
  },

  renameNote: async (id, title) => {
    const note = await notely.notes.update({ id, patch: { title } })
    set((state) => ({ notes: state.notes.map((item) => (item.id === id ? note : item)) }))
  },

  moveNote: async (id, folderId) => {
    const note = await notely.notes.update({ id, patch: { folderId } })
    set((state) => ({ notes: state.notes.map((item) => (item.id === id ? note : item)) }))
  },

  toggleNoteFlag: async (id, flag) => {
    const current = get().notes.find((note) => note.id === id)
    if (!current) return
    const note = await notely.notes.update({ id, patch: { [flag]: !current[flag] } })
    set((state) => ({ notes: state.notes.map((item) => (item.id === id ? note : item)) }))
  },

  duplicateNote: async (id) => {
    const note = await notely.notes.duplicate({ id })
    set((state) => ({ notes: [...state.notes, note], selectedNoteId: note.id }))
    const projectId = get().projectId
    if (projectId) void useProjectsStore.getState().refresh(projectId)
    return note
  },

  deleteNote: async (id) => {
    await notely.notes.delete({ id })
    const removed = get().notes.find((note) => note.id === id)
    set((state) => ({
      notes: state.notes.filter((note) => note.id !== id),
      deletedNotes: removed
        ? [{ ...removed, deletedAt: Date.now() }, ...state.deletedNotes]
        : state.deletedNotes,
      selectedNoteId: state.selectedNoteId === id ? null : state.selectedNoteId
    }))
    const projectId = get().projectId
    if (projectId) void useProjectsStore.getState().refresh(projectId)
  },

  restoreNote: async (id) => {
    const note = await notely.notes.restore({ id })
    set((state) => ({
      notes: [...state.notes, note],
      deletedNotes: state.deletedNotes.filter((item) => item.id !== id),
      selectedNoteId: note.id
    }))
    const projectId = get().projectId
    if (projectId) void useProjectsStore.getState().refresh(projectId)
  },

  purgeNote: async (id) => {
    await notely.notes.purge({ id })
    set((state) => ({ deletedNotes: state.deletedNotes.filter((item) => item.id !== id) }))
  },

  reorderNotes: async (orderedIds) => {
    const projectId = get().projectId
    if (!projectId) return
    const order = new Map(orderedIds.map((id, index) => [id, index]))
    set((state) => ({
      notes: state.notes.map((note) =>
        order.has(note.id) ? { ...note, sortOrder: order.get(note.id)! } : note
      )
    }))
    await notely.notes.reorder({ projectId, orderedIds })
  },

  search: async (query) => {
    const projectId = get().projectId
    set({ searchQuery: query })
    if (!projectId || query.trim().length === 0) {
      set({ searchHits: [] })
      return
    }
    try {
      const hits = await notely.notes.search({ projectId, query, limit: 50 })
      if (get().searchQuery === query) set({ searchHits: hits })
    } catch {
      set({ searchHits: [] })
    }
  },

  markExternalChange: (noteId, kind) =>
    set((state) => ({ externalChanges: { ...state.externalChanges, [noteId]: kind } })),

  clearExternalChange: (noteId) =>
    set((state) => {
      const next = { ...state.externalChanges }
      delete next[noteId]
      return { externalChanges: next }
    })
}))

function isInSubtree(folders: Folder[], rootId: string, folderId: string | null): boolean {
  let current = folderId ? folders.find((folder) => folder.id === folderId) : undefined
  let guard = 0
  while (current && guard < 64) {
    if (current.id === rootId) return true
    current = current.parentId
      ? folders.find((folder) => folder.id === current!.parentId)
      : undefined
    guard += 1
  }
  return false
}

export const useSelectedNote = () =>
  useNotesStore((state) => state.notes.find((note) => note.id === state.selectedNoteId) ?? null)
