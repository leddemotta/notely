import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase, type DatabaseHandle } from '@main/database/client'
import { MediaRepository } from '@main/repositories/media-repository'
import { ProjectRepository } from '@main/repositories/project-repository'
import { MediaService, normalizePath } from '@main/services/media/media-service'
import { MEDIA_SCAN_LIMITS } from '@shared/schemas/media'
import {
  buildSequentialNames,
  classifyMediaFile,
  fileExtension,
  hasThumbnail,
  mediaPreviewKind,
  previewContentType,
  isValidFileName
} from '@shared/utils/media'

describe('media classification', () => {
  it('extracts lower-case extensions', () => {
    expect(fileExtension('Photo.JPG')).toBe('jpg')
    expect(fileExtension('archive.tar.gz')).toBe('gz')
    expect(fileExtension('.gitignore')).toBe('')
    expect(fileExtension('README')).toBe('')
    expect(fileExtension('trailing.')).toBe('')
  })

  it('groups files by extension', () => {
    expect(classifyMediaFile('logo.png')).toBe('image')
    expect(classifyMediaFile('clip.MP4')).toBe('video')
    expect(classifyMediaFile('song.flac')).toBe('audio')
    expect(classifyMediaFile('contract.pdf')).toBe('pdf')
    expect(classifyMediaFile('report.docx')).toBe('document')
    expect(classifyMediaFile('mockup.fig')).toBe('design')
    expect(classifyMediaFile('icon.svg')).toBe('design')
    expect(classifyMediaFile('bundle.zip')).toBeNull()
    expect(classifyMediaFile('main.ts')).toBeNull()
    expect(classifyMediaFile('notes.md')).toBeNull()
    expect(classifyMediaFile('resources.pak')).toBeNull()
    expect(classifyMediaFile('Makefile')).toBeNull()
  })

  it('offers thumbnails for browser-renderable images only', () => {
    expect(hasThumbnail('a.png')).toBe(true)
    expect(hasThumbnail('a.svg')).toBe(true)
    expect(hasThumbnail('a.heic')).toBe(false)
    expect(hasThumbnail('a.psd')).toBe(false)
    expect(hasThumbnail('a.mp4')).toBe(false)
  })

  it('knows which files the in-app viewer can show', () => {
    expect(mediaPreviewKind('a.PNG')).toBe('image')
    expect(mediaPreviewKind('clip.mp4')).toBe('video')
    expect(mediaPreviewKind('clip.mov')).toBe('video')
    expect(mediaPreviewKind('clip.avi')).toBeNull()
    expect(mediaPreviewKind('spec.pdf')).toBe('pdf')
    expect(mediaPreviewKind('brief.docx')).toBeNull()
    expect(previewContentType('clip.webm')).toBe('video/webm')
    expect(previewContentType('spec.pdf')).toBe('application/pdf')
    expect(previewContentType('a.png')).toBeNull()
  })
})

describe('file names', () => {
  it('accepts ordinary names and refuses what Windows refuses', () => {
    expect(isValidFileName('Trip to Rio 01.jpg')).toBe(true)
    expect(isValidFileName('ação-ñ.png')).toBe(true)
    expect(isValidFileName('')).toBe(false)
    expect(isValidFileName('.')).toBe(false)
    expect(isValidFileName('..')).toBe(false)
    expect(isValidFileName('a/b.png')).toBe(false)
    expect(isValidFileName('a\\b.png')).toBe(false)
    expect(isValidFileName('a:b.png')).toBe(false)
    expect(isValidFileName('a|b.png')).toBe(false)
    expect(isValidFileName('a?b.png')).toBe(false)
    expect(isValidFileName('a\u0001b.png')).toBe(false)
    expect(isValidFileName('CON')).toBe(false)
    expect(isValidFileName('lpt1.txt')).toBe(false)
    expect(isValidFileName('trailing.')).toBe(false)
    expect(isValidFileName('trailing ')).toBe(false)
    expect(isValidFileName('x'.repeat(256))).toBe(false)
  })

  it('builds sequential names that keep extensions and pad the numbers', () => {
    const fileNames = ['a.JPG', 'b.png', 'c']
    // Extensions are normalised to lower case, like everywhere else in the media tab.
    expect(buildSequentialNames({ baseName: ' Trip ', fileNames })).toEqual([
      'Trip-01.jpg',
      'Trip-02.png',
      'Trip-03'
    ])
    expect(buildSequentialNames({ baseName: 'Trip', fileNames, start: 99 })).toEqual([
      'Trip-099.jpg',
      'Trip-100.png',
      'Trip-101'
    ])
    expect(
      buildSequentialNames({ baseName: 'Trip', fileNames, position: 'prefix', separator: ' ' })
    ).toEqual(['01 Trip.jpg', '02 Trip.png', '03 Trip'])
    expect(buildSequentialNames({ baseName: 'Cover', fileNames: ['x.png'] })).toEqual(['Cover.png'])
    expect(buildSequentialNames({ baseName: 'Cover', fileNames: [] })).toEqual([])
  })
})

describe('MediaService', () => {
  let root: string
  let db: DatabaseHandle
  let service: MediaService
  let projectId: string

  const write = async (relative: string, content = 'x') => {
    const file = join(root, ...relative.split('/'))
    await fs.mkdir(join(file, '..'), { recursive: true })
    await fs.writeFile(file, content)
    return file
  }

  beforeEach(async () => {
    root = await fs.mkdtemp(join(tmpdir(), 'notely-media-'))
    db = openDatabase({ path: ':memory:' })
    const projects = new ProjectRepository(db.db)
    projectId = projects.insert({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Media project',
      description: null,
      websiteUrl: null,
      repositoryUrl: null,
      color: null,
      status: 'active',
      isFavorite: false,
      sortOrder: 0
    }).id
    service = new MediaService(new MediaRepository(db.db), projects)
  })

  afterEach(async () => {
    db.close()
    await fs.rm(root, { recursive: true, force: true })
  })

  it('links folders once, normalizes the path and reports whether it exists', async () => {
    const folder = join(root, 'assets')
    await write('assets/a.png')
    const created = await service.addSources(projectId, 'folder', [`${folder}\\`, folder])
    expect(created).toHaveLength(1)
    expect(created[0]).toMatchObject({
      path: normalizePath(folder),
      kind: 'folder',
      recursive: true,
      exists: true,
      name: 'assets',
      label: null
    })
    const again = await service.addSources(projectId, 'folder', [folder])
    expect(again).toEqual([])
    expect(await service.listSources(projectId)).toHaveLength(1)

    await fs.rm(folder, { recursive: true, force: true })
    const [source] = await service.listSources(projectId)
    expect(source.exists).toBe(false)
    const scan = await service.scan(projectId)
    expect(scan.files).toEqual([])
  })

  it('refuses relative, UNC and missing paths and kind mismatches', async () => {
    await expect(service.addSources(projectId, 'folder', ['relative/dir'])).rejects.toMatchObject({
      code: 'INVALID_PATH'
    })
    await expect(
      service.addSources(projectId, 'folder', ['\\\\server\\share\\media'])
    ).rejects.toMatchObject({ code: 'INVALID_PATH' })
    await expect(
      service.addSources(projectId, 'folder', [join(root, 'does-not-exist')])
    ).rejects.toMatchObject({ code: 'INVALID_PATH' })
    const file = await write('single.pdf')
    await expect(service.addSources(projectId, 'folder', [file])).rejects.toMatchObject({
      code: 'INVALID_PATH'
    })
    await expect(
      service.addSources('22222222-2222-4222-8222-222222222222', 'folder', [root])
    ).rejects.toMatchObject({ code: 'PROJECT_NOT_FOUND' })
  })

  it('scans folders recursively, lists media only and skips hidden and tooling folders', async () => {
    await write('media/photo.jpg')
    await write('media/video/clip.mp4')
    await write('media/docs/spec.pdf')
    await write('media/docs/deep/brief.docx')
    await write('media/docs/deep/notes.md')
    await write('media/.cache/ignored.png')
    await write('media/node_modules/pkg/ignored.js')
    await write('media/app.js')
    await write('media/resources.pak')
    await write('media/README')
    await service.addSources(projectId, 'folder', [join(root, 'media')])

    const scan = await service.scan(projectId)
    expect(scan.truncated).toBe(false)
    expect(scan.files.map((file) => file.relativePath).sort()).toEqual([
      'docs/deep/brief.docx',
      'docs/spec.pdf',
      'photo.jpg',
      'video/clip.mp4'
    ])
    const byName = new Map(scan.files.map((file) => [file.name, file]))
    expect(byName.get('photo.jpg')).toMatchObject({ group: 'image', thumbnail: true })
    expect(byName.get('clip.mp4')).toMatchObject({
      group: 'video',
      thumbnail: false,
      preview: 'video'
    })
    expect(byName.get('spec.pdf')).toMatchObject({ group: 'pdf', extension: 'pdf', preview: 'pdf' })
    expect(byName.get('brief.docx')).toMatchObject({ group: 'document', extension: 'docx' })
    expect(byName.get('photo.jpg')?.sizeBytes).toBe(1)
    const times = scan.files.map((file) => file.modifiedAt)
    expect(times).toEqual([...times].sort((a, b) => b - a))
  })

  it('renames files in place, refusing collisions and bad names, and follows single-file sources', async () => {
    await write('shots/one.png')
    await write('shots/two.png')
    await write('shots/taken.png')
    const single = await write('poster.jpg')
    await service.addSources(projectId, 'folder', [join(root, 'shots')])
    await service.addSources(projectId, 'file', [single])
    const before = await service.scan(projectId)
    const byName = (name: string) => {
      const file = before.files.find((item) => item.name === name)
      if (!file) throw new Error(`missing ${name}`)
      return { sourceId: file.sourceId, relativePath: file.relativePath }
    }

    const result = await service.renameFiles([
      { ref: byName('one.png'), newName: 'Trip-01.png' },
      { ref: byName('two.png'), newName: 'taken.png' },
      { ref: byName('taken.png'), newName: 'bad:name.png' },
      { ref: byName('poster.jpg'), newName: 'Poster-final.jpg' },
      { ref: { sourceId: byName('one.png').sourceId, relativePath: 'ghost.png' }, newName: 'g.png' }
    ])
    expect(result.renamed).toBe(2)
    expect(result.failed.map((item) => item.reason).sort()).toEqual([
      'INVALID_NAME',
      'NOT_FOUND',
      'TARGET_EXISTS'
    ])

    const after = await service.scan(projectId)
    expect(after.files.map((file) => file.name).sort()).toEqual([
      'Poster-final.jpg',
      'Trip-01.png',
      'taken.png',
      'two.png'
    ])
    // The single-file source now points at the renamed file.
    const sources = await service.listSources(projectId)
    const fileSource = sources.find((source) => source.kind === 'file')
    expect(fileSource?.path).toBe(normalizePath(join(root, 'Poster-final.jpg')))
    expect(fileSource?.exists).toBe(true)

    // Changing only the case of a name is allowed on a case-insensitive disk.
    const renamedCase = await service.renameFiles([{ ref: byName('two.png'), newName: 'TWO.png' }])
    expect(renamedCase.renamed).toBe(1)
  })

  it('lists only the top level when recursion is off and single files as their own source', async () => {
    await write('flat/top.png')
    await write('flat/nested/inner.png')
    const [folder] = await service.addSources(projectId, 'folder', [join(root, 'flat')])
    await service.updateSource({ id: folder.id, patch: { recursive: false, label: 'Brand' } })
    const file = await write('loose.pdf')
    await service.addSources(projectId, 'file', [file])

    const scan = await service.scan(projectId)
    expect(scan.sources.map((source) => source.name)).toEqual(['Brand', 'loose.pdf'])
    expect(scan.files.map((entry) => entry.relativePath).sort()).toEqual(['', 'top.png'])
    expect(scan.files.find((entry) => entry.name === 'loose.pdf')).toMatchObject({
      sourceId: scan.sources[1].id,
      relativePath: ''
    })
  })

  it('stops at the file limit and reports truncation', async () => {
    const limit = MEDIA_SCAN_LIMITS.maxFiles
    const folder = join(root, 'many')
    await fs.mkdir(folder, { recursive: true })
    await Promise.all(
      Array.from({ length: limit + 5 }, (_, index) =>
        fs.writeFile(join(folder, `f${index}.png`), '')
      )
    )
    await service.addSources(projectId, 'folder', [folder])
    const scan = await service.scan(projectId)
    expect(scan.files).toHaveLength(limit)
    expect(scan.truncated).toBe(true)
  }, 60_000)

  it('resolves files only inside their source', async () => {
    await write('safe/ok.png')
    await write('outside.png')
    const [source] = await service.addSources(projectId, 'folder', [join(root, 'safe')])

    await expect(
      service.resolveFile({ sourceId: source.id, relativePath: 'ok.png' })
    ).resolves.toBe(join(root, 'safe', 'ok.png'))
    for (const relativePath of ['../outside.png', '..', '', '/ok.png', 'C:/ok.png', 'x\0y']) {
      await expect(
        service.resolveFile({ sourceId: source.id, relativePath }),
        relativePath
      ).rejects.toMatchObject({ code: 'INVALID_PATH' })
    }
    await expect(
      service.resolveFile({ sourceId: source.id, relativePath: 'missing.png' })
    ).rejects.toMatchObject({ code: 'FILE_NOT_FOUND' })
    await expect(
      service.resolveFile({
        sourceId: '33333333-3333-4333-8333-333333333333',
        relativePath: 'ok.png'
      })
    ).rejects.toMatchObject({ code: 'SOURCE_NOT_FOUND' })

    expect(service.resolvePreviewPath(source.id, 'ok.png')).toBe(join(root, 'safe', 'ok.png'))
    expect(service.resolvePreviewPath(source.id, '../outside.png')).toBeNull()
    expect(service.resolvePreviewPath(source.id, 'ok.psd')).toBeNull()
    await write('safe/clip.mp4')
    await write('safe/brief.docx')
    expect(service.resolvePreviewPath(source.id, 'clip.mp4')).toBe(join(root, 'safe', 'clip.mp4'))
    expect(service.resolvePreviewPath(source.id, 'brief.docx')).toBeNull()

    const file = await write('alone.svg')
    const [single] = await service.addSources(projectId, 'file', [file])
    await expect(service.resolveFile({ sourceId: single.id, relativePath: '' })).resolves.toBe(file)
    await expect(
      service.resolveFile({ sourceId: single.id, relativePath: 'other.svg' })
    ).rejects.toMatchObject({ code: 'INVALID_PATH' })
    expect(service.resolvePreviewPath(single.id, '')).toBe(file)
  })

  it('removes sources and drops them when the project is deleted', async () => {
    await write('a/x.png')
    await write('b/y.png')
    const [a, b] = await service.addSources(projectId, 'folder', [join(root, 'a'), join(root, 'b')])
    service.removeSource(a.id)
    expect((await service.listSources(projectId)).map((source) => source.id)).toEqual([b.id])
    expect(() => service.removeSource(a.id)).toThrowError(/not found/)

    new ProjectRepository(db.db).delete(projectId)
    expect(new MediaRepository(db.db).get(b.id)).toBeNull()
  })
})
