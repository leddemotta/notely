import { describe, expect, it } from 'vitest'
import { isInMediaLocation, mediaFolderTrail, mediaSubfolders } from '@shared/utils/media'

const file = (sourceId: string, relativePath: string) => ({ sourceId, relativePath })

const files = [
  file('a', 'cover.png'),
  file('a', 'Shoot 10/1.jpg'),
  file('a', 'Shoot 2/1.jpg'),
  file('a', 'Shoot 2/raw/1.psd'),
  file('a', 'Shoot 2/raw/2.psd'),
  file('a', 'Shoot 20/1.jpg'),
  file('b', 'Shoot 2/other.png'),
  file('single', '')
]

describe('media folders', () => {
  it('keeps the files of a folder and of the folders below it', () => {
    const inside = (sourceId: string, folder: string) =>
      files
        .filter((entry) => isInMediaLocation(entry, { sourceId, folder }))
        .map((entry) => entry.relativePath)
    expect(inside('a', '')).toHaveLength(6)
    // "Shoot 20" starts with the same text but is another folder.
    expect(inside('a', 'Shoot 2')).toEqual([
      'Shoot 2/1.jpg',
      'Shoot 2/raw/1.psd',
      'Shoot 2/raw/2.psd'
    ])
    expect(inside('b', 'Shoot 2')).toEqual(['Shoot 2/other.png'])
    expect(inside('single', '')).toEqual([''])
  })

  it('lists the next level only, in natural order, counting deeper files', () => {
    expect(mediaSubfolders(files, { sourceId: 'a', folder: '' })).toEqual([
      { name: 'Shoot 2', folder: 'Shoot 2', count: 3 },
      { name: 'Shoot 10', folder: 'Shoot 10', count: 1 },
      { name: 'Shoot 20', folder: 'Shoot 20', count: 1 }
    ])
    expect(mediaSubfolders(files, { sourceId: 'a', folder: 'Shoot 2' })).toEqual([
      { name: 'raw', folder: 'Shoot 2/raw', count: 2 }
    ])
    expect(mediaSubfolders(files, { sourceId: 'a', folder: 'Shoot 2/raw' })).toEqual([])
    expect(mediaSubfolders(files, { sourceId: 'single', folder: '' })).toEqual([])
  })

  it('splits a folder into the steps that lead to it', () => {
    expect(mediaFolderTrail('')).toEqual([])
    expect(mediaFolderTrail('Shoot 2/raw')).toEqual([
      { name: 'Shoot 2', folder: 'Shoot 2' },
      { name: 'raw', folder: 'Shoot 2/raw' }
    ])
  })
})
