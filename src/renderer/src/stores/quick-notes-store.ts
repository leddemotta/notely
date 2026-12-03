import { create } from 'zustand'
import type {
  CreateQuickNoteInput,
  QuickNote,
  TransferQuickNoteToNoteInput,
  TransferQuickNoteToNoteResult,
  UpdateQuickNoteInput
} from '@shared/schemas/quick-notes'
import { notely } from '@/lib/notely-api'
import { useProjectsStore } from '@/stores/projects-store'

interface QuickNotesState {
  items: QuickNote[]
  loading: boolean
  error: string | null

  load: () => Promise<void>
  create: (input?: CreateQuickNoteInput) => Promise<QuickNote>
  update: (input: UpdateQuickNoteInput) => Promise<QuickNote>
  remove: (id: string) => Promise<void>
  transferToNote: (input: TransferQuickNoteToNoteInput) => Promise<TransferQuickNoteToNoteResult>
}

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error))

export const useQuickNotesStore = create<QuickNotesState>((set) => ({
  items: [],
  loading: false,
  error: null,

  load: async () => {
    set({ loading: true, error: null })
    try {
      const items = await notely.quickNotes.list()
      set({ items, loading: false })
    } catch (error) {
      set({ loading: false, error: errorMessage(error) })
    }
  },

  create: async (input = {}) => {
    const created = await notely.quickNotes.create(input)
    set((state) => ({ items: [created, ...state.items] }))
    return created
  },

  update: async (input) => {
    const updated = await notely.quickNotes.update(input)
    set((state) => ({
      items: state.items.map((item) => (item.id === updated.id ? updated : item))
    }))
    return updated
  },

  remove: async (id) => {
    await notely.quickNotes.delete({ id })
    set((state) => ({ items: state.items.filter((item) => item.id !== id) }))
  },

  transferToNote: async (input) => {
    const result = await notely.quickNotes.transferToNote(input)
    if (result.removed) {
      set((state) => ({ items: state.items.filter((item) => item.id !== input.id) }))
    }
    void useProjectsStore.getState().refresh(input.projectId)
    return result
  }
}))
