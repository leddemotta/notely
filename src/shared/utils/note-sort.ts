import type { NoteSort } from '../schemas/settings'

interface SortableNote {
  title: string
  isPinned: boolean
  sortOrder: number
  createdAt: number
  updatedAt: number
}

interface SortableFolder {
  name: string
  sortOrder: number
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** Pinned notes always come first; the chosen order applies inside each group. */
export function compareNotes(sort: NoteSort): (a: SortableNote, b: SortableNote) => number {
  return (a, b) => {
    const pinned = Number(b.isPinned) - Number(a.isPinned)
    if (pinned !== 0) return pinned
    const byTitle = collator.compare(a.title, b.title)
    switch (sort) {
      case 'title-asc':
        return byTitle
      case 'title-desc':
        return -byTitle
      case 'updated':
        return b.updatedAt - a.updatedAt || byTitle
      case 'created':
        return b.createdAt - a.createdAt || byTitle
      case 'manual':
        return a.sortOrder - b.sortOrder || byTitle
    }
  }
}

/** Folders follow the title orders; the date orders keep them in their usual order. */
export function compareFolders(sort: NoteSort): (a: SortableFolder, b: SortableFolder) => number {
  return (a, b) => {
    const byName = collator.compare(a.name, b.name)
    if (sort === 'title-asc') return byName
    if (sort === 'title-desc') return -byName
    return a.sortOrder - b.sortOrder || byName
  }
}

/**
 * Moves `activeId` to the place of `overId` in one folder's list of note ids and returns the new
 * order, or null when nothing changes.
 */
export function moveNoteId(ids: string[], activeId: string, overId: string): string[] | null {
  const from = ids.indexOf(activeId)
  const to = ids.indexOf(overId)
  if (from === -1 || to === -1 || from === to) return null
  const next = [...ids]
  next.splice(from, 1)
  next.splice(to, 0, activeId)
  return next
}
