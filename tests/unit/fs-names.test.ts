import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { joinPosix, toPosix, toSafeName, uniqueFileName } from '@main/utils/fs-names'

let dir: string
beforeEach(async () => {
  dir = await fs.mkdtemp(join(tmpdir(), 'notely-names-'))
})
afterEach(async () => {
  await fs.rm(dir, { recursive: true, force: true })
})

describe('toSafeName', () => {
  it('strips characters that are invalid in Windows file names', () => {
    expect(toSafeName('Meeting: notes <v2>?')).toBe('Meeting notes v2')
    expect(toSafeName('a/b\\c|d*e"f')).toBe('abcdef')
  })
  it('keeps accents and collapses whitespace', () => {
    expect(toSafeName('  Reunião   de  planejamento ')).toBe('Reunião de planejamento')
  })
  it('falls back for empty or reserved names and trims trailing dots', () => {
    expect(toSafeName('   ')).toBe('untitled')
    expect(toSafeName('con')).toBe('untitled')
    expect(toSafeName('ends with dots...')).toBe('ends with dots')
    expect(toSafeName('x'.repeat(300)).length).toBeLessThanOrEqual(120)
  })
})

describe('uniqueFileName', () => {
  it('adds a numeric suffix when the name is taken', async () => {
    await fs.writeFile(join(dir, 'note.md'), '')
    await fs.writeFile(join(dir, 'note (2).md'), '')
    expect(await uniqueFileName(dir, 'note.md')).toBe('note (3).md')
    expect(await uniqueFileName(dir, 'other.md')).toBe('other.md')
  })
  it('keeps the excluded (current) name', async () => {
    await fs.writeFile(join(dir, 'note.md'), '')
    expect(await uniqueFileName(dir, 'note.md', { exclude: 'note.md' })).toBe('note.md')
  })
})

describe('posix helpers', () => {
  it('converts separators and joins segments', () => {
    expect(toPosix('a\\b\\c.md')).toBe('a/b/c.md')
    expect(joinPosix('', 'folder', null, 'file.md')).toBe('folder/file.md')
  })
})
