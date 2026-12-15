import { create } from 'zustand'
import type {
  Bookmark,
  Category,
  CreateBookmarkInput,
  MetadataResult,
  UpdateBookmarkInput
} from '@shared/schemas/bookmarks'
import { notely } from '@/lib/notely-api'

type Status = 'idle' | 'loading' | 'ready' | 'error'

interface BookmarksState {
  bookmarks: Bookmark[]
  categories: Category[]
  status: Status
  error: string | null
  load: () => Promise<void>
  create: (input: CreateBookmarkInput) => Promise<{ bookmark: Bookmark; metadata: MetadataResult }>
  update: (input: UpdateBookmarkInput) => Promise<Bookmark>
  /** Replaces the bookmark's tags. */
  setTags: (id: string, tagIds: string[]) => Promise<void>
  refresh: (id: string) => Promise<MetadataResult>
  remove: (id: string) => Promise<void>
  toggleFavorite: (id: string) => Promise<void>
  reorder: (orderedIds: string[]) => Promise<void>
  createCategory: (name: string) => Promise<Category>
  renameCategory: (id: string, name: string) => Promise<void>
  deleteCategory: (id: string) => Promise<void>
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

function sortBookmarks(list: Bookmark[]): Bookmark[] {
  return [...list].sort(
    (a, b) =>
      Number(b.isFavorite) - Number(a.isFavorite) ||
      a.sortOrder - b.sortOrder ||
      a.title.localeCompare(b.title)
  )
}

export const useBookmarksStore = create<BookmarksState>((set, get) => ({
  bookmarks: [],
  categories: [],
  status: 'idle',
  error: null,

  load: async () => {
    set({ status: 'loading', error: null })
    try {
      const [bookmarks, categories] = await Promise.all([
        notely.bookmarks.list({ favoritesOnly: false }),
        notely.categories.list()
      ])
      set({ bookmarks: sortBookmarks(bookmarks), categories, status: 'ready' })
    } catch (error) {
      set({ status: 'error', error: message(error) })
    }
  },

  create: async (input) => {
    const result = await notely.bookmarks.create(input)
    await get().load()
    return result
  },

  setTags: async (id, tagIds) => {
    await notely.tags.set({ target: 'bookmark', id, tagIds })
    await get().load()
  },

  update: async (input) => {
    const bookmark = await notely.bookmarks.update(input)
    set((state) => ({
      bookmarks: sortBookmarks(
        state.bookmarks.map((item) => (item.id === bookmark.id ? bookmark : item))
      )
    }))
    void get().load()
    return bookmark
  },

  refresh: async (id) => {
    const { bookmark, metadata } = await notely.bookmarks.refresh({ id })
    set((state) => ({
      bookmarks: sortBookmarks(
        state.bookmarks.map((item) => (item.id === bookmark.id ? bookmark : item))
      )
    }))
    return metadata
  },

  remove: async (id) => {
    await notely.bookmarks.delete({ id })
    set((state) => ({ bookmarks: state.bookmarks.filter((item) => item.id !== id) }))
    void get().load()
  },

  toggleFavorite: async (id) => {
    const current = get().bookmarks.find((item) => item.id === id)
    if (!current) return
    await get().update({ id, patch: { isFavorite: !current.isFavorite } })
  },

  reorder: async (orderedIds) => {
    const order = new Map(orderedIds.map((id, index) => [id, index]))
    set((state) => ({
      bookmarks: sortBookmarks(
        state.bookmarks.map((item) =>
          order.has(item.id) ? { ...item, sortOrder: order.get(item.id)! } : item
        )
      )
    }))
    await notely.bookmarks.reorder({ orderedIds })
  },

  createCategory: async (name) => {
    const category = await notely.categories.create({ name })
    set((state) => ({ categories: [...state.categories, category] }))
    return category
  },

  renameCategory: async (id, name) => {
    const category = await notely.categories.update({ id, patch: { name } })
    set((state) => ({
      categories: state.categories.map((item) => (item.id === id ? category : item))
    }))
  },

  deleteCategory: async (id) => {
    await notely.categories.delete({ id })
    await get().load()
  }
}))
