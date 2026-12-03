import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createServer, type Server } from 'node:http'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase, type DatabaseHandle } from '@main/database/client'
import { BookmarkRepository } from '@main/repositories/bookmark-repository'
import { ProjectRepository } from '@main/repositories/project-repository'
import { BookmarkService, normalizeBookmarkUrl } from '@main/services/bookmarks/bookmark-service'
import {
  MetadataError,
  assertSafeUrl,
  fetchPageMetadata,
  isBlockedAddress,
  safeLookup
} from '@main/services/bookmarks/metadata-fetcher'
import { buildDataPaths, ensureDataDirectories } from '@main/services/storage/data-paths'

describe('SSRF protection', () => {
  it('blocks private, loopback, link-local and multicast addresses', () => {
    for (const address of [
      '127.0.0.1',
      '10.1.2.3',
      '172.16.0.1',
      '192.168.1.1',
      '169.254.169.254',
      '0.0.0.0',
      '224.0.0.1',
      '::1',
      'fe80::1',
      'fd00::1',
      '::ffff:127.0.0.1'
    ]) {
      expect(isBlockedAddress(address), address).toBe(true)
    }
    for (const address of [
      '64:ff9b::7f00:1',
      '::7f00:1',
      '::127.0.0.1',
      'fe90::1',
      'febf::1',
      'fec0::1',
      '2002:7f00:1::1',
      '198.18.0.1',
      '192.0.0.8',
      '0:0:0:0:0:ffff:7f00:1',
      'not-an-ip'
    ]) {
      expect(isBlockedAddress(address), address).toBe(true)
    }
    for (const address of ['8.8.8.8', '1.1.1.1', '2606:4700::1111', '2a00:1450:4001:80b::200e']) {
      expect(isBlockedAddress(address), address).toBe(false)
    }
  })

  it('rejects unsupported schemes, credentials and local hosts', async () => {
    await expect(assertSafeUrl('file:///C:/x')).rejects.toMatchObject({ code: 'UNSUPPORTED' })
    await expect(assertSafeUrl('ftp://example.com')).rejects.toMatchObject({ code: 'UNSUPPORTED' })
    await expect(assertSafeUrl('http://user:pw@example.com')).rejects.toMatchObject({
      code: 'INVALID_URL'
    })
    await expect(assertSafeUrl('http://localhost:3000')).rejects.toMatchObject({
      code: 'BLOCKED_ADDRESS'
    })
    await expect(assertSafeUrl('http://127.0.0.1/')).rejects.toMatchObject({
      code: 'BLOCKED_ADDRESS'
    })
    await expect(assertSafeUrl('http://192.168.0.10/')).rejects.toMatchObject({
      code: 'BLOCKED_ADDRESS'
    })
    await expect(assertSafeUrl('not a url')).rejects.toMatchObject({ code: 'INVALID_URL' })
  })

  it('never fetches a page served on the loopback interface', async () => {
    await expect(fetchPageMetadata('http://127.0.0.1:1/')).rejects.toMatchObject({
      code: 'BLOCKED_ADDRESS'
    })
  })

  it('checks the resolved address at connect time (no DNS rebinding window)', async () => {
    // localtest.me style names resolve to 127.0.0.1; the lookup used by the socket must refuse it.
    const result = await new Promise<string>((resolveResult) =>
      safeLookup('localhost', {}, (error) =>
        resolveResult(error ? (error as MetadataError).code : 'ok')
      )
    )
    expect(result).toBe('BLOCKED_ADDRESS')
  })
})

describe('normalizeBookmarkUrl', () => {
  it('adds https, lowercases the host and drops fragments', () => {
    expect(normalizeBookmarkUrl('Example.COM/Docs#top')).toBe('https://example.com/Docs')
    expect(normalizeBookmarkUrl('http://example.com')).toBe('http://example.com/')
    expect(() => normalizeBookmarkUrl('javascript:alert(1)')).toThrow(/http/)
  })
})

describe('bookmark service', () => {
  let root: string
  let db: DatabaseHandle
  let service: BookmarkService
  let server: Server
  let port: number

  beforeAll(async () => {
    server = createServer((request, response) => {
      if (request.url === '/favicon.ico') {
        response.writeHead(200, { 'content-type': 'image/x-icon' })
        response.end(Buffer.from([0, 0, 1, 0]))
        return
      }
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      response.end(
        '<html><head><title>Fixture page</title><meta name="description" content="A page"><script>document.title="hacked"</script></head><body>Hi</body></html>'
      )
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    port = typeof address === 'object' && address ? address.port : 0
  })

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  })

  beforeEach(async () => {
    root = await fs.mkdtemp(join(tmpdir(), 'notely-bm-'))
    const paths = buildDataPaths(root)
    await ensureDataDirectories(paths)
    db = openDatabase({ path: ':memory:' })
    service = new BookmarkService(
      new BookmarkRepository(db.db),
      new ProjectRepository(db.db),
      paths
    )
  })

  afterEach(async () => {
    db.close()
    await fs.rm(root, { recursive: true, force: true })
  })

  it('seeds the default categories', () => {
    const names = service.listCategories().map((category) => category.name)
    expect(names).toContain('Development')
    expect(names).toContain('Repositories')
    expect(names).toHaveLength(16)
  })

  it('creates a bookmark without fetching, detects duplicates and allows forcing', async () => {
    const { bookmark } = await service.create({ url: 'example.com/path', fetchMetadata: false })
    expect(bookmark.url).toBe('https://example.com/path')
    expect(bookmark.title).toBe('example.com')
    expect(service.findDuplicate('https://EXAMPLE.com/path#x')?.id).toBe(bookmark.id)
    await expect(
      service.create({ url: 'example.com/path', fetchMetadata: false })
    ).rejects.toMatchObject({ code: 'DUPLICATE', duplicateId: bookmark.id })
    const forced = await service.create({
      url: 'example.com/path',
      fetchMetadata: false,
      allowDuplicate: true
    })
    expect(forced.bookmark.id).not.toBe(bookmark.id)
  })

  it('refuses to fetch metadata from local servers and still stores the bookmark', async () => {
    const { bookmark, metadata } = await service.create({
      url: `http://127.0.0.1:${port}/`,
      fetchMetadata: true
    })
    expect(metadata.warning).toMatch(/Private addresses/)
    expect(bookmark.title).toBe('127.0.0.1')
    expect(bookmark.faviconUrl).toBeNull()
  })

  it('updates, favourites, reorders, manages categories and deletes', async () => {
    const category = service.createCategory('Reading')
    expect(() => service.createCategory('reading')).toThrow(/already exists/)
    const a = (
      await service.create({ url: 'a.example', fetchMetadata: false, categoryId: category.id })
    ).bookmark
    const b = (await service.create({ url: 'b.example', fetchMetadata: false })).bookmark
    const updated = await service.update({ id: b.id, patch: { title: 'B site', isFavorite: true } })
    expect(updated.title).toBe('B site')
    expect(service.list({ favoritesOnly: true }).map((item) => item.id)).toEqual([b.id])
    expect(
      service.list({ categoryId: category.id, favoritesOnly: false }).map((item) => item.id)
    ).toEqual([a.id])
    service.reorder([b.id, a.id])
    expect(service.list({ favoritesOnly: false }).map((item) => item.id)).toEqual([b.id, a.id])
    service.deleteCategory(category.id)
    expect(service.get(a.id).categoryId).toBeNull()
    await service.delete(a.id)
    expect(() => service.get(a.id)).toThrow(/not found/)
  })
})
