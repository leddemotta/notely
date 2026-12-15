import { create } from 'zustand'
import type { CreateTagInput, Tag, UpdateTagInput } from '@shared/schemas/tags'
import { notely } from '@/lib/notely-api'

interface TagsState {
  tags: Tag[]
  loaded: boolean
  load: () => Promise<void>
  create: (input: CreateTagInput) => Promise<Tag>
  update: (input: UpdateTagInput) => Promise<Tag>
  remove: (id: string) => Promise<void>
}

/** The shared tag list (names and colours only; which item has which tag lives on the item). */
export const useTagsStore = create<TagsState>((set, get) => ({
  tags: [],
  loaded: false,
  load: async () => {
    const tags = await notely.tags.list()
    set({ tags, loaded: true })
  },
  create: async (input) => {
    const tag = await notely.tags.create(input)
    await get().load()
    return tag
  },
  update: async (input) => {
    const tag = await notely.tags.update(input)
    await get().load()
    return tag
  },
  remove: async (id) => {
    await notely.tags.delete({ id })
    await get().load()
  }
}))

/** Loads the list once per session (later changes reload it through the store actions). */
export function ensureTagsLoaded(): void {
  const state = useTagsStore.getState()
  if (!state.loaded) void state.load().catch(() => undefined)
}
