import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase, type DatabaseHandle } from '@main/database/client'
import { ProjectRepository } from '@main/repositories/project-repository'
import { FolderRepository } from '@main/repositories/folder-repository'
import { NoteRepository } from '@main/repositories/note-repository'
import { ProjectService } from '@main/services/projects/project-service'
import { FolderService } from '@main/services/notes/folder-service'
import { NoteHistoryService } from '@main/services/notes/note-history-service'
import { NotePaths } from '@main/services/notes/note-paths'
import { NoteService } from '@main/services/notes/note-service'
import { buildDataPaths, ensureDataDirectories } from '@main/services/storage/data-paths'
import { Pandoc } from '@main/services/conversion/pandoc'
import { sanitizeImportedHtml } from '@main/services/conversion/html-sanitizer'
import {
  ConversionService,
  isEmbeddableTarget,
  rewriteMediaPaths,
  sanitizeExportMarkdown,
  stripMarkdown
} from '@main/services/conversion/conversion-service'

describe('sanitizeImportedHtml', () => {
  it('removes scripts, event handlers and dangerous URLs but keeps structure', () => {
    const html = `<h1 onclick="x()">Title</h1><script>alert(1)</script><p>Hi <a href="javascript:alert(1)">bad</a> <a href="https://ok.example">ok</a></p><iframe src="https://evil"></iframe><img src="data:image/png;base64,AAAA"><u>under</u>`
    const clean = sanitizeImportedHtml(html)
    expect(clean).not.toContain('script')
    expect(clean).not.toContain('onclick')
    expect(clean).not.toContain('javascript:')
    expect(clean).not.toContain('iframe')
    expect(clean).toContain('<h1>Title</h1>')
    expect(clean).toContain('href="https://ok.example"')
    expect(clean).toContain('<u>under</u>')
  })
})

describe('helpers', () => {
  it('rewrites extracted media paths relative to the note', () => {
    const md = '![a](C:\\data\\projects\\p\\assets\\key\\media\\image1.png)'
    const out = rewriteMediaPaths(
      md,
      'C:\\data\\projects\\p\\assets\\key',
      'C:\\data\\projects\\p\\notes'
    )
    expect(out).toBe('![a](../assets/key\\media\\image1.png)'.replace('key\\media', 'key\\media'))
    expect(out.startsWith('![a](../assets/key')).toBe(true)
  })
  it('strips markdown syntax for plain text export', () => {
    expect(stripMarkdown('# Title\n\n**bold** and [link](https://x)')).toBe(
      'Title\n\nbold and link'
    )
  })
})

describe('pandoc conversions', () => {
  let root: string
  let db: DatabaseHandle
  let conversion: ConversionService
  let notes: NoteService
  let projectId: string
  const pandoc = new Pandoc()

  beforeEach(async () => {
    root = await fs.mkdtemp(join(tmpdir(), 'notely-conv-'))
    const dataPaths = buildDataPaths(root)
    await ensureDataDirectories(dataPaths)
    db = openDatabase({ path: ':memory:' })
    const paths = new NotePaths(dataPaths)
    const noteRepo = new NoteRepository(db.db)
    const folderRepo = new FolderRepository(db.db)
    const history = new NoteHistoryService(noteRepo, paths)
    const folders = new FolderService(folderRepo, paths)
    notes = new NoteService(noteRepo, folderRepo, folders, history, paths)
    const projects = new ProjectService(new ProjectRepository(db.db), noteRepo, paths)
    projectId = (await projects.create({ name: 'Conv' })).id
    conversion = new ConversionService(pandoc, notes, paths, dataPaths)
  })

  afterEach(async () => {
    db.close()
    await fs.rm(root, { recursive: true, force: true })
  })

  it('reports Pandoc availability', async () => {
    const status = await conversion.status()
    expect(typeof status.pandocAvailable).toBe('boolean')
    if (!status.pandocAvailable) {
      expect(status.exportFormats).toEqual(['md', 'txt'])
    }
  })

  it('imports markdown and text files, keeping the originals', async () => {
    const source = join(root, 'input.md')
    await fs.writeFile(source, '# Imported\n\nBody', 'utf8')
    const result = await conversion.importFiles(projectId, null, [source])
    expect(result.notes).toHaveLength(1)
    expect(result.notes[0].title).toBe('input')
    expect((await notes.read(result.notes[0].id)).content).toBe('# Imported\n\nBody')
    expect(await fs.readdir(join(root, 'projects', projectId, 'originals'))).toEqual(['input.md'])
  })

  it('round-trips a document through DOCX when Pandoc is installed', async () => {
    const info = await pandoc.detect()
    if (!info) return // documented limitation: DOCX needs Pandoc
    const markdown = [
      '# Title',
      '',
      'Paragraph with **bold**, *italic* and a [link](https://example.com).',
      '',
      '- item one',
      '- item two',
      '  - nested',
      '',
      '1. first',
      '2. second',
      '',
      '> quote',
      '',
      '| A | B |',
      '|---|---|',
      '| 1 | 2 |',
      ''
    ].join('\n')
    const note = await notes.create({
      projectId,
      folderId: null,
      title: 'Round trip',
      content: markdown
    })
    const docx = join(root, 'out.docx')
    const warnings = await conversion.exportNote(note.id, 'docx', docx)
    expect(await fs.stat(docx).then((stat) => stat.size)).toBeGreaterThan(1000)
    expect(warnings.every((warning) => !/error/i.test(warning))).toBe(true)

    const imported = await conversion.importFiles(projectId, null, [docx])
    expect(imported.notes).toHaveLength(1)
    const back = (await notes.read(imported.notes[0].id)).content
    expect(back).toContain('# Title')
    expect(back).toMatch(/\*\*bold\*\*/)
    expect(back).toMatch(/\*italic\*/)
    expect(back).toContain('[link](https://example.com)')
    expect(back).toMatch(/^[-*] item one/m)
    expect(back).toMatch(/^\s+[-*] nested/m)
    expect(back).toMatch(/^1\.\s+first/m)
    expect(back).toMatch(/^> quote/m)
    expect(back).toMatch(/\|\s*A\s*\|\s*B\s*\|/)
    expect(await fs.readdir(join(root, 'projects', projectId, 'originals'))).toContain('out.docx')
  })

  it('imports sanitized HTML and exports HTML when Pandoc is installed', async () => {
    const info = await pandoc.detect()
    if (!info) return
    const source = join(root, 'page.html')
    await fs.writeFile(
      source,
      '<h2>Heading</h2><p>Text <strong>bold</strong></p><script>alert(1)</script>',
      'utf8'
    )
    const result = await conversion.importFiles(projectId, null, [source])
    const content = (await notes.read(result.notes[0].id)).content
    expect(content).toContain('## Heading')
    expect(content).toContain('**bold**')
    expect(content).not.toContain('alert')

    const out = join(root, 'out.html')
    await conversion.exportNote(result.notes[0].id, 'html', out)
    const html = await fs.readFile(out, 'utf8')
    expect(html).toContain('<h2')
    expect(html).toContain('<strong>bold</strong>')
  })
})

describe('export sanitizing', () => {
  const inside = (target: string) => !target.startsWith('..')

  it('keeps project images and data URIs', () => {
    expect(isEmbeddableTarget('../assets/a.png', () => true)).toBe(true)
    expect(isEmbeddableTarget('assets/a%20b.png', inside)).toBe(true)
    expect(isEmbeddableTarget('data:image/png;base64,AAAA', inside)).toBe(true)
  })

  it('refuses absolute, UNC, drive-letter, escaping and remote targets', () => {
    for (const target of [
      'C:/Users/v/.ssh/id_rsa',
      '/etc/passwd',
      '\\\\host\\share\\x.png',
      '//host/x.png',
      'file:///C:/x.png',
      'https://tracker.example.com/p.gif',
      '../../../../vault/keyring.enc',
      '%2e%2e/secret',
      'C%3A/Windows/win.ini'
    ]) {
      expect(isEmbeddableTarget(target, inside), target).toBe(false)
    }
  })

  it('rewrites unsafe images, raw HTML and reference definitions', () => {
    const output = sanitizeExportMarkdown(
      [
        '![ok](assets/a.png)',
        '![key](C:/Users/v/.ssh/id_rsa)',
        '![pixel](https://tracker.example.com/p.gif "t")',
        '<img src="file:///C:/x.png" alt="raw">',
        '<script src="file:///C:/evil.js"></script>',
        '[ref]: ../../../vault/keyring.enc',
        '[web]: https://example.com'
      ].join('\n'),
      inside
    )
    expect(output).toContain('![ok](assets/a.png)')
    expect(output).not.toContain('id_rsa')
    expect(output).toContain('[pixel](https://tracker.example.com/p.gif)')
    expect(output).not.toContain('<img')
    expect(output).toContain('raw')
    expect(output).not.toContain('<script')
    expect(output).toContain('[ref]: #')
    expect(output).toContain('[web]: https://example.com')
  })

  it('never embeds videos: web videos become links, files their title or name', () => {
    const output = sanitizeExportMarkdown(
      [
        '![Demo](assets/demo.mp4)',
        '![](assets/My%20clip.webm)',
        '![](<file:///D:/Videos/trip.mov>)',
        '![Talk](https://youtu.be/dQw4w9WgXcQ)'
      ].join('\n'),
      inside
    )
    expect(output.split('\n')).toEqual([
      'Demo',
      'My clip.webm',
      'trip.mov',
      '[Talk](https://www.youtube.com/watch?v=dQw4w9WgXcQ)'
    ])
  })
})
