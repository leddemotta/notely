import { describe, expect, it } from 'vitest'
import { compareFolders, compareNotes, moveNoteId } from '../../src/shared/utils/note-sort'

const note = (
  title: string,
  extra: Partial<Parameters<ReturnType<typeof compareNotes>>[0]> = {}
) => ({
  title,
  isPinned: false,
  sortOrder: 0,
  createdAt: 0,
  updatedAt: 0,
  ...extra
})

const titles = (list: { title: string }[]) => list.map((item) => item.title)

describe('compareNotes', () => {
  const notes = [
    note('beta', { sortOrder: 0, createdAt: 30, updatedAt: 10 }),
    note('Alpha', { sortOrder: 2, createdAt: 10, updatedAt: 30 }),
    note('Note 10', { sortOrder: 1, createdAt: 20, updatedAt: 20 }),
    note('Note 9', { sortOrder: 3, createdAt: 5, updatedAt: 5 }),
    note('Pinned', { isPinned: true, sortOrder: 9, createdAt: 1, updatedAt: 1 })
  ]

  it('keeps pinned notes first in every order', () => {
    for (const sort of ['manual', 'title-asc', 'title-desc', 'updated', 'created'] as const)
      expect([...notes].sort(compareNotes(sort))[0].title).toBe('Pinned')
  })

  it('sorts by the manual order, titles (natural, case-insensitive) and dates', () => {
    expect(titles([...notes].sort(compareNotes('manual')))).toEqual([
      'Pinned',
      'beta',
      'Note 10',
      'Alpha',
      'Note 9'
    ])
    expect(titles([...notes].sort(compareNotes('title-asc')))).toEqual([
      'Pinned',
      'Alpha',
      'beta',
      'Note 9',
      'Note 10'
    ])
    expect(titles([...notes].sort(compareNotes('title-desc'))).slice(1)).toEqual([
      'Note 10',
      'Note 9',
      'beta',
      'Alpha'
    ])
    expect(titles([...notes].sort(compareNotes('updated'))).slice(1)).toEqual([
      'Alpha',
      'Note 10',
      'beta',
      'Note 9'
    ])
    expect(titles([...notes].sort(compareNotes('created'))).slice(1)).toEqual([
      'beta',
      'Note 10',
      'Alpha',
      'Note 9'
    ])
  })
})

describe('compareFolders', () => {
  const folders = [
    { name: 'b', sortOrder: 0 },
    { name: 'a', sortOrder: 1 }
  ]
  it('follows the title orders and keeps the saved order otherwise', () => {
    expect([...folders].sort(compareFolders('title-asc')).map((f) => f.name)).toEqual(['a', 'b'])
    expect([...folders].sort(compareFolders('title-desc')).map((f) => f.name)).toEqual(['b', 'a'])
    expect([...folders].sort(compareFolders('updated')).map((f) => f.name)).toEqual(['b', 'a'])
  })
})

describe('moveNoteId', () => {
  it('moves an id to the place of another, both ways', () => {
    expect(moveNoteId(['a', 'b', 'c', 'd'], 'a', 'c')).toEqual(['b', 'c', 'a', 'd'])
    expect(moveNoteId(['a', 'b', 'c', 'd'], 'd', 'b')).toEqual(['a', 'd', 'b', 'c'])
  })

  it('returns null when nothing changes or an id is unknown', () => {
    expect(moveNoteId(['a', 'b'], 'a', 'a')).toBeNull()
    expect(moveNoteId(['a', 'b'], 'a', 'z')).toBeNull()
  })
})
