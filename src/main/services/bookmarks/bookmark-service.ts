import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { ASSET_PROTOCOL } from '@shared/constants/storage'
import type {
  Bookmark,
  Category,
  CreateBookmarkInput,
  MetadataResult,
  UpdateBookmarkInput
} from '@shared/schemas/bookmarks'
import { createBookmarkInputSchema, updateBookmarkInputSchema } from '@shared/schemas/bookmarks'
import type { Bookmark as BookmarkRow } from '@main/database/schemas'
import { BookmarkRepository, type CategoryRecord } from '@main/repositories/bookmark-repository'
import { ProjectRepository } from '@main/repositories/project-repository'
import type { DataPaths } from '@main/services/storage/data-paths'
import {
  FAVICON_EXTENSIONS,
  MetadataError,
  fetchFavicon,
  fetchPageMetadata
} from '@main/services/bookmarks/metadata-fetcher'
import { logger } from '@main/utils/logger'

export class BookmarkError extends Error {
  constructor(
    readonly code: 'NOT_FOUND' | 'DUPLICATE' | 'INVALID',
    message: string,
    readonly duplicateId?: string
  ) {
    super(message)
    this.name = 'BookmarkError'
  }
}

/** Normalises user input into a canonical http(s) URL used for storage and duplicate checks. */
export function normalizeBookmarkUrl(input: string): string {
  const trimmed = input.trim()
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`
  let url: URL
  try {
    url = new URL(candidate)
  } catch {
    throw new BookmarkError('INVALID', 'Invalid URL')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new BookmarkError('INVALID', 'Only http and https bookmarks are supported')
  }
  url.hash = ''
  url.hostname = url.hostname.toLowerCase()
  if (url.pathname === '/' && !url.search) url.pathname = '/'
  return url.toString()
}

export class BookmarkService {
  constructor(
    private readonly bookmarks: BookmarkRepository,
    private readonly projects: ProjectRepository,
    private readonly paths: DataPaths,
    /** Tag ids per bookmark (the tag service); without it bookmarks have no tags. */
    private readonly tagIds?: (ids: string[]) => Map<string, string[]>,
    /** A bookmark was deleted: drop its tag links. */
    private readonly onDeleted?: (id: string) => void
  ) {}

  list(filter: { categoryId?: string; projectId?: string; favoritesOnly: boolean }): Bookmark[] {
    return this.bookmarks.list(filter).map((row) => this.toDto(row))
  }

  get(id: string): Bookmark {
    const row = this.bookmarks.get(id)
    if (!row) throw new BookmarkError('NOT_FOUND', 'Bookmark not found')
    return this.toDto(row)
  }

  findDuplicate(url: string, exceptId?: string): Bookmark | null {
    const row = this.bookmarks.findByUrl(normalizeBookmarkUrl(url), exceptId)
    return row ? this.toDto(row) : null
  }

  async create(
    input: CreateBookmarkInput
  ): Promise<{ bookmark: Bookmark; metadata: MetadataResult }> {
    const data = createBookmarkInputSchema.parse(input)
    const url = normalizeBookmarkUrl(data.url)
    const duplicate = this.bookmarks.findByUrl(url)
    if (duplicate && !data.allowDuplicate) {
      throw new BookmarkError('DUPLICATE', 'A bookmark with this URL already exists', duplicate.id)
    }
    this.assertRelations(data.categoryId, data.projectId)

    const id = randomUUID()
    let metadata: MetadataResult = {
      title: null,
      description: null,
      faviconFetched: false,
      warning: null
    }
    let faviconPath: string | null = null
    if (data.fetchMetadata) {
      const fetched = await this.fetchMetadata(id, url)
      metadata = fetched.result
      faviconPath = fetched.faviconPath
    }
    const row = this.bookmarks.insert({
      id,
      title: data.title ?? metadata.title ?? new URL(url).hostname.replace(/^www\./, ''),
      url,
      description: data.description ?? metadata.description,
      faviconPath,
      categoryId: data.categoryId,
      projectId: data.projectId,
      isFavorite: data.isFavorite,
      sortOrder: this.bookmarks.nextSortOrder()
    })
    return { bookmark: this.toDto(row), metadata }
  }

  async update(input: UpdateBookmarkInput): Promise<Bookmark> {
    const { id, patch } = updateBookmarkInputSchema.parse(input)
    const current = this.bookmarks.get(id)
    if (!current) throw new BookmarkError('NOT_FOUND', 'Bookmark not found')
    this.assertRelations(patch.categoryId ?? null, patch.projectId ?? null)
    const changes: Parameters<BookmarkRepository['update']>[1] = { ...patch }
    if (patch.url !== undefined) {
      const url = normalizeBookmarkUrl(patch.url)
      const duplicate = this.bookmarks.findByUrl(url, id)
      if (duplicate)
        throw new BookmarkError(
          'DUPLICATE',
          'A bookmark with this URL already exists',
          duplicate.id
        )
      changes.url = url
    }
    return this.toDto(this.bookmarks.update(id, changes)!)
  }

  async refreshMetadata(id: string): Promise<{ bookmark: Bookmark; metadata: MetadataResult }> {
    const current = this.bookmarks.get(id)
    if (!current) throw new BookmarkError('NOT_FOUND', 'Bookmark not found')
    const fetched = await this.fetchMetadata(id, current.url)
    const row = this.bookmarks.update(id, {
      title: fetched.result.title ?? current.title,
      description: fetched.result.description ?? current.description,
      faviconPath: fetched.faviconPath ?? current.faviconPath
    })!
    return { bookmark: this.toDto(row), metadata: fetched.result }
  }

  async delete(id: string): Promise<void> {
    const current = this.bookmarks.get(id)
    if (!current) throw new BookmarkError('NOT_FOUND', 'Bookmark not found')
    if (current.faviconPath) {
      await fs.rm(join(this.paths.directories.favicons, current.faviconPath), { force: true })
    }
    this.bookmarks.delete(id)
    this.onDeleted?.(id)
  }

  reorder(orderedIds: string[]): void {
    this.bookmarks.setOrders(orderedIds)
  }

  // ---- Categories ----

  listCategories(): Category[] {
    return this.bookmarks.listCategories().map(toCategoryDto)
  }

  createCategory(name: string): Category {
    if (this.bookmarks.findCategoryByName(name)) {
      throw new BookmarkError('DUPLICATE', 'A category with this name already exists')
    }
    const row = this.bookmarks.insertCategory({
      id: randomUUID(),
      name,
      sortOrder: this.bookmarks.nextCategorySortOrder()
    })
    return toCategoryDto({ ...row, bookmarkCount: 0 })
  }

  updateCategory(id: string, patch: { name?: string; sortOrder?: number }): Category {
    const current = this.bookmarks.getCategory(id)
    if (!current) throw new BookmarkError('NOT_FOUND', 'Category not found')
    if (patch.name) {
      const clash = this.bookmarks.findCategoryByName(patch.name)
      if (clash && clash.id !== id)
        throw new BookmarkError('DUPLICATE', 'A category with this name already exists')
    }
    this.bookmarks.updateCategory(id, patch)
    return this.listCategories().find((category) => category.id === id)!
  }

  deleteCategory(id: string): void {
    const current = this.bookmarks.getCategory(id)
    if (!current) throw new BookmarkError('NOT_FOUND', 'Category not found')
    this.bookmarks.deleteCategory(id)
  }

  // ---- Helpers ----

  private async fetchMetadata(
    bookmarkId: string,
    url: string
  ): Promise<{ result: MetadataResult; faviconPath: string | null }> {
    try {
      const page = await fetchPageMetadata(url)
      let faviconPath: string | null = null
      if (page.faviconUrl) {
        const favicon = await fetchFavicon(page.faviconUrl)
        if (favicon) {
          const extension = FAVICON_EXTENSIONS[favicon.contentType] ?? '.ico'
          faviconPath = `${bookmarkId}${extension}`
          await fs.mkdir(this.paths.directories.favicons, { recursive: true })
          await fs.writeFile(join(this.paths.directories.favicons, faviconPath), favicon.bytes)
        }
      }
      return {
        result: {
          title: page.title,
          description: page.description,
          faviconFetched: faviconPath !== null,
          warning: null
        },
        faviconPath
      }
    } catch (error) {
      const warning = error instanceof MetadataError ? error.message : 'Could not fetch metadata'
      logger.warn('Bookmark metadata unavailable', { error: warning })
      return {
        result: { title: null, description: null, faviconFetched: false, warning },
        faviconPath: null
      }
    }
  }

  private assertRelations(categoryId: string | null, projectId: string | null): void {
    if (categoryId && !this.bookmarks.getCategory(categoryId)) {
      throw new BookmarkError('INVALID', 'Category not found')
    }
    if (projectId && !this.projects.get(projectId))
      throw new BookmarkError('INVALID', 'Project not found')
  }

  private toDto(row: BookmarkRow): Bookmark {
    return {
      id: row.id,
      title: row.title,
      url: row.url,
      description: row.description,
      faviconUrl: row.faviconPath
        ? `${ASSET_PROTOCOL}://favicons/${encodeURIComponent(row.faviconPath)}?v=${row.updatedAt.getTime()}`
        : null,
      categoryId: row.categoryId,
      projectId: row.projectId,
      isFavorite: row.isFavorite,
      tagIds: this.tagIds?.([row.id]).get(row.id) ?? [],
      sortOrder: row.sortOrder,
      createdAt: row.createdAt.getTime(),
      updatedAt: row.updatedAt.getTime()
    }
  }
}

function toCategoryDto(row: CategoryRecord): Category {
  return {
    id: row.id,
    name: row.name,
    isDefault: row.isDefault,
    sortOrder: row.sortOrder,
    bookmarkCount: row.bookmarkCount
  }
}
