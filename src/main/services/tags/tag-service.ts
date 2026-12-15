import { randomUUID } from 'node:crypto'
import type { TaggableEntity } from '@main/database/schemas'
import { TagRepository, type TagRow } from '@main/repositories/tag-repository'
import {
  createTagInputSchema,
  MAX_TAGS_PER_ITEM,
  tagColorSchema,
  updateTagInputSchema,
  type CreateTagInput,
  type Tag,
  type UpdateTagInput
} from '@shared/schemas/tags'

export class TagError extends Error {
  constructor(
    readonly code: 'NOT_FOUND' | 'CONFLICT' | 'INVALID',
    message: string
  ) {
    super(message)
    this.name = 'TagError'
  }
}

/** One shared tag list for tasks, projects, bookmarks and vault entries. */
export class TagService {
  constructor(private readonly tags: TagRepository) {}

  list(): Tag[] {
    return this.tags.list().map((row) => toDto(row, Number(row.usage)))
  }

  /** Creates a tag, or returns the existing one with the same name (case ignored). */
  create(input: CreateTagInput): Tag {
    const data = createTagInputSchema.parse(input)
    const existing = this.tags.findByName(data.name)
    if (existing) return toDto(existing, this.usageOf(existing.id))
    return toDto(this.tags.insert({ id: randomUUID(), name: data.name, color: data.color }), 0)
  }

  update(input: UpdateTagInput): Tag {
    const data = updateTagInputSchema.parse(input)
    if (!this.tags.get(data.id)) throw new TagError('NOT_FOUND', 'Tag not found')
    if (data.name !== undefined) {
      const clash = this.tags.findByName(data.name)
      if (clash && clash.id !== data.id)
        throw new TagError('CONFLICT', 'A tag with this name exists')
    }
    const updated = this.tags.update(data.id, { name: data.name, color: data.color })
    if (!updated) throw new TagError('NOT_FOUND', 'Tag not found')
    return toDto(updated, this.usageOf(updated.id))
  }

  /** Deletes the tag everywhere (vault records drop unknown ids when they are next saved). */
  delete(id: string): void {
    if (!this.tags.get(id)) throw new TagError('NOT_FOUND', 'Tag not found')
    this.tags.delete(id)
  }

  /** Replaces the tags of a task, project or bookmark; unknown ids are rejected. */
  setTags(entityType: TaggableEntity, entityId: string, tagIds: string[]): string[] {
    const unique = this.validIds(tagIds)
    this.tags.setEntityTags(entityType, entityId, unique)
    return this.tagIdsOf(entityType, entityId)
  }

  /** Keeps the known tag ids (unique, at most `MAX_TAGS_PER_ITEM`); throws on unknown ones. */
  validIds(tagIds: string[]): string[] {
    const unique = [...new Set(tagIds)]
    if (unique.length > MAX_TAGS_PER_ITEM) throw new TagError('INVALID', 'Too many tags')
    const known = new Set(this.tags.existing(unique))
    if (unique.some((id) => !known.has(id))) throw new TagError('INVALID', 'Unknown tag')
    return unique
  }

  /** Drops ids of deleted tags (vault records keep ids inside the encrypted file). */
  knownIds(tagIds: readonly string[]): string[] {
    const known = new Set(this.tags.existing([...new Set(tagIds)]))
    return tagIds.filter((id, index) => known.has(id) && tagIds.indexOf(id) === index)
  }

  tagIdsOf(entityType: TaggableEntity, entityId: string): string[] {
    return this.tags.tagIdsFor(entityType, [entityId]).get(entityId) ?? []
  }

  tagIdsFor(entityType: TaggableEntity, entityIds: string[]): Map<string, string[]> {
    return this.tags.tagIdsFor(entityType, entityIds)
  }

  removeEntities(entityType: TaggableEntity, entityIds: string[]): void {
    this.tags.removeEntities(entityType, entityIds)
  }

  sweepOrphans(): number {
    return this.tags.sweepOrphans()
  }

  private usageOf(id: string): number {
    return Number(this.tags.list().find((row) => row.id === id)?.usage ?? 0)
  }
}

function toDto(row: TagRow, usage: number): Tag {
  const color = tagColorSchema.safeParse(row.color)
  return {
    id: row.id,
    name: row.name,
    color: color.success ? color.data : null,
    usage,
    createdAt: row.createdAt.getTime()
  }
}
